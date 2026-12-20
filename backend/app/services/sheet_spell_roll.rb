# Resolve one casting path's dice for Play and spell summaries.
class SheetSpellRoll
  attr_reader :level, :stats, :blast

  # @param path [CharacterSpell] - The selected path, linked to a catalog spell.
  # @param casting [SheetCasting] - Casting statistics for the same character.
  def initialize(path, casting)
    @spell = path.spell
    @character = path.character
    @stats = casting.path_casting(path)
    @level = stats[:cast_at_level] || @spell.level
    @abilities = SheetAbilities.new(@character)
    if @spell.external_key == "eldritch-blast" && @spell.content_source.reference_key == SrdImporter::SOURCE_KEY
      @blast = EldritchBlast.new(@character.total_level, @abilities, feature_keys)
    end
  end

  def damage
    data = @spell.data["damage"]
    return unless data

    dice = if level.zero?
      scaled(data["damage_at_character_level"], @character.total_level)
    else
      scaled(data["damage_at_slot_level"], level)
    end
    return unless dice

    bonus = blast ? blast.damage_bonus : 0
    { dice: expression(dice, bonus), type: data.dig("damage_type", "external_key") }
  end

  def healing
    dice = scaled(@spell.data["heal_at_slot_level"], level)
    return unless dice

    bonus = level.positive? && feature_keys.include?("disciple-of-life") ? 2 + level : 0
    expression(dice, bonus)
  end

  # Each beam deals the same damage. The Spells tab can use the beam count on its own.
  class EldritchBlast
    attr_reader :damage_bonus, :beams

    # @param level [Integer] - Total character level across all classes.
    # @param abilities [SheetAbilities] - The caster's modifiers, independent of path overrides.
    # @param features [Array<String>] - SRD feature keys on this sheet.
    def initialize(level, abilities, features)
      count = 1 + [ 5, 11, 17 ].count { |threshold| level >= threshold }
      @beams = "#{SheetResources::NUMBER_WORDS[count]} #{"beam".pluralize(count)}"
      @damage_bonus = abilities.modifier("cha") if features.include?("eldritch-invocation-agonizing-blast")
      @repelling = features.include?("eldritch-invocation-repelling-blast")
    end

    def summary
      @repelling ? "#{beams}, pushes 10 ft" : beams
    end
  end

  private

  def feature_keys
    @character.character_features.filter_map do |row|
      row.feature.external_key if row.feature&.content_source&.reference_key == SrdImporter::SOURCE_KEY
    end
  end

  # Some tables only include levels at which the dice change.
  def scaled(table, level)
    table&.select { |key, _| key.to_i <= level }&.max_by { |key, _| key.to_i }&.last
  end

  def expression(dice, bonus)
    base = dice.delete(" ")
    if base.end_with?("+MOD")
      modifier = stats[:ability] && @abilities.modifier(stats[:ability])
      return base unless modifier

      base = base.delete_suffix("+MOD")
      bonus += modifier
    end
    bonus&.nonzero? ? base + format("%+d", bonus) : base
  end
end
