# Resolve one casting path's dice for Play and spell summaries.
class SheetSpellRoll
  attr_reader :level, :stats

  # @param path [CharacterSpell] - The selected path, linked to a catalog spell.
  # @param casting [SheetCasting] - Casting statistics for the same character.
  def initialize(path, casting)
    @spell = path.spell
    @character = path.character
    @stats = casting.path_casting(path)
    @level = stats[:cast_at_level] || @spell.level
    @abilities = SheetAbilities.new(@character)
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

    bonus = blast? && feature?("eldritch-invocation-agonizing-blast") ? @abilities.modifier("cha") : 0
    { dice: expression(dice, bonus), type: data.dig("damage_type", "external_key") }
  end

  def healing
    dice = scaled(@spell.data["heal_at_slot_level"], level)
    return unless dice

    bonus = level.positive? && feature?("disciple-of-life") ? 2 + level : 0
    expression(dice, bonus)
  end

  def blast_summary
    return unless blast?

    count = 1 + [ 5, 11, 17 ].count { |threshold| @character.total_level >= threshold }
    text = "#{SheetResources::NUMBER_WORDS[count]} #{"beam".pluralize(count)}"
    text += ", pushes 10 ft" if feature?("eldritch-invocation-repelling-blast")
    text
  end

  private

  def blast?
    @spell.external_key == "eldritch-blast" && @spell.content_source.reference_key == SrdImporter::SOURCE_KEY
  end

  def feature?(key)
    @character.character_features.any? do |row|
      row.feature&.external_key == key && row.feature.content_source.reference_key == SrdImporter::SOURCE_KEY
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
