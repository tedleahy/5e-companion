# Read-only ability and training calculations for one sheet.
class SheetAbilities
  SCORES = %w[strength dexterity constitution intelligence wisdom charisma].freeze

  # @param character [Character] - Character with the classes, training and features to use for this read.
  def initialize(character)
    @character = character
  end

  def abilities
    SCORES.map do |column|
      ability = column.first(3)
      { ability: ability, score: @character[column], modifier: modifier(ability) }
    end
  end

  # @param ability [String] - Three-letter ability key, such as dex.
  def modifier(ability)
    score = @character[SCORES.find { |column| column.start_with?(ability) }]
    (score - 10).div(2) if score
  end

  def proficiency_bonus
    level = @character.total_level
    2 + (level - 1).div(4) if level.positive?
  end

  def saving_throws
    saves = training("saving_throw").index_by { |row| (row.proficiency || row).ability }
    CharacterPayloads::ABILITIES.map do |ability|
      row = saves[ability]
      { ability: ability, proficient: row.present?,
        bonus: bonus(ability, row ? proficiency_bonus : 0, row&.bonus_override) }
    end
  end

  private

  def training(category)
    @character.character_proficiencies.select { |row| (row.proficiency || row).category == category }
  end

  def bonus(ability, increase, override)
    base = modifier(ability)
    calculated = base + increase if base && increase
    { value: override || calculated, calculated: calculated, override: override }
  end

  public

  def skills
    rows = training("skill").index_by { |row| row.proficiency&.external_key || row.name.downcase.parameterize.prepend("skill-") }
    source = ContentSource.find_by!(reference_key: SrdImporter::SOURCE_KEY)
    Proficiency.active.where(content_source: source, category: "skill").order(:external_key).map do |skill|
      skill_result(skill, rows[skill.external_key])
    end
  end

  private

  def skill_result(skill, row)
    key = skill.external_key.delete_prefix("skill-").tr("-", "_")
    ability = row&.ability && !row.proficiency ? row.ability : skill.ability
    rank = row&.rank_override || row&.rank
    increase = case rank
    when "expertise" then proficiency_bonus&.*(2)
    when "proficient" then proficiency_bonus
    when "half" then proficiency_bonus&.div(2)
    else 0
    end
    { key: key, name: skill.name.delete_prefix("Skill: "), ability: ability, rank: rank,
      rank_overridden: !row&.rank_override.nil?, bonus: bonus(ability, increase, row&.bonus_override) }
  end
end
