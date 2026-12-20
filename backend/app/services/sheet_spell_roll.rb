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
    if SheetActions::Srd.key(@spell) == "eldritch-blast"
      @blast = EldritchBlast.new(@character.total_level, @abilities, SheetActions::Srd.feature_keys(@character))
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

  # @return [String, nil] - Complete hit point phrase for Play and spell summaries.
  def hit_point_summary
    dice = scaled(@spell.data["heal_at_slot_level"], level)
    return unless dice

    # The SRD stores temporary hit points in the healing table, but they never restore HP.
    if SheetActions::Srd.key(@spell) == "false-life"
      return "gives #{expression(dice, 0)} temporary hit points"
    end

    bonus = level.positive? && SheetActions::Srd.feature_keys(@character).include?("disciple-of-life") ? 2 + level : 0
    "heals #{expression(dice, bonus)}"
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
    # Some dice already end in a flat amount, such as 70 or 4d8+15. Show one total instead of two.
    flat = base[/(\A|[+-])\d+\z/].to_s
    total = flat.to_i + bonus.to_i
    base = base.delete_suffix(flat)
    return total.to_s if base.empty?

    total.zero? ? base : base + format("%+d", total)
  end
end
