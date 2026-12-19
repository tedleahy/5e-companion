# Read-only ability and training calculations for one sheet.
class SheetAbilities
  SCORES = %w[strength dexterity constitution intelligence wisdom charisma].index_by { |column| column.first(3) }.freeze

  # @param character [Character] - Character with the classes, training and features to use for this read.
  def initialize(character)
    @character = character
  end

  def abilities
    SCORES.map do |ability, column|
      { ability: ability, score: @character[column], modifier: modifier(ability) }
    end
  end

  # @param ability [String] - Three-letter ability key, such as dex.
  def modifier(ability)
    score = @character[SCORES.fetch(ability)]
    (score - 10).div(2) if score
  end

  def proficiency_bonus
    level = @character.total_level
    2 + (level - 1).div(4) if level.positive?
  end

  def saving_throws
    saves = training("saving_throw").group_by { |row| (row.proficiency || row).ability }
    CharacterPayloads::ABILITIES.map do |ability|
      rows = saves.fetch(ability, [])
      { ability: ability, proficient: rows.any?,
        bonus: bonus(ability, rows.any? ? proficiency_bonus : 0, bonus_override(rows)), }
    end
  end

  def skills
    @skills ||= standard_skills.map do |skill|
      skill_result(skill, skill_training.fetch(skill.external_key, []))
    end
  end

  def passives
    by_key = skills.index_by { |skill| skill[:key] }
    %i[perception investigation insight].index_with do |key|
      value = by_key.fetch(key.to_s).dig(:bonus, :value)
      10 + value if value
    end
  end

  def skills_note
    half_rules.map(&:note).join(" ").presence
  end

  # @param ability [String] - Ability of an otherwise untrained check, including initiative.
  # @return [Integer, nil] - Extra points from a feature, or nil without a known bonus.
  def half_bonus(ability)
    rule = half_rules.find { |candidate| candidate.applies?(ability) }
    rule.bonus(proficiency_bonus) if rule && proficiency_bonus
  end

  # Physical checks use the more generous half when both features apply.
  class RemarkableAthlete
    def self.applies?(ability)
      %w[str dex con].include?(ability)
    end

    def self.bonus(proficiency)
      (proficiency + 1).div(2)
    end

    def self.note
      "Remarkable athlete adds half proficiency, rounded up, to Strength, Dexterity and Constitution checks without proficiency, initiative included."
    end
  end

  # Applies to any untrained ability check.
  class JackOfAllTrades
    def self.applies?(_ability)
      true
    end

    def self.bonus(proficiency)
      proficiency.div(2)
    end

    def self.note
      "Jack of all trades adds half proficiency, rounded down, to checks without proficiency, initiative included."
    end
  end

  HALF_RULES = { "remarkable-athlete" => RemarkableAthlete, "jack-of-all-trades" => JackOfAllTrades }.freeze

  private

  def standard_skills
    source = ContentSource.find_by!(reference_key: SrdImporter::SOURCE_KEY)
    Proficiency.active.where(content_source: source, category: "skill").order(:external_key)
  end

  def skill_training
    @skill_training ||= training("skill").group_by do |row|
      row.proficiency&.external_key || "skill-#{row.name.parameterize}"
    end
  end

  def half_rules
    @half_rules ||= begin
      features = @character.character_features.filter_map(&:feature).select do |feature|
        feature.content_source.reference_key == SrdImporter::SOURCE_KEY
      end
      HALF_RULES.filter_map { |key, rule| rule if features.any? { |feature| feature.external_key == key } }
    end
  end

  def training(category)
    # max_by keeps the first tied rank. Use the same priority for ability and conflicting overrides.
    @character.character_proficiencies.select { |row| (row.proficiency || row).category == category }
      .sort_by { |row| [ row.proficiency ? 0 : 1, row.id.to_i ] }
  end

  def bonus_override(rows)
    rows.find { |row| !row.bonus_override.nil? }&.bonus_override
  end

  def bonus(ability, increase, override)
    base = modifier(ability)
    calculated = base + increase if base && increase
    { value: override || calculated, calculated: calculated, override: override }
  end

  def skill_result(skill, rows)
    key = skill.external_key.delete_prefix("skill-").tr("-", "_")
    ability = (rows.first&.proficiency || rows.first)&.ability || skill.ability
    row = rows.max_by { |candidate| CharacterPayloads::RANKS.index(candidate.rank_override || candidate.rank) }
    rank = row&.rank_override || row&.rank
    rank ||= "half" if half_rules.any? { |rule| rule.applies?(ability) }
    increase = case rank
    when "expertise" then proficiency_bonus&.*(2)
    when "proficient" then proficiency_bonus
    when "half" then half_bonus(ability) || proficiency_bonus&.div(2)
    else 0
    end
    { key: key, name: skill.name.delete_prefix("Skill: "), ability: ability, rank: rank,
      rank_overridden: !row&.rank_override.nil?, bonus: bonus(ability, increase, bonus_override(rows)), }
  end
end
