# Resolve one casting path's dice for Play and spell summaries.
class SheetSpellRoll
  # SRD spells whose upcasting adds projectiles rather than changing one die roll.
  PROJECTILES = {
    "scorching-ray" => [ 1, "ray" ],
    "magic-missile" => [ 2, "dart" ],
  }.freeze

  # SRD spells whose structured damage string combines two damage types.
  SPLIT_DAMAGE_TYPES = {
    "ice-storm" => %w[bludgeoning cold],
    "flame-strike" => %w[fire radiant],
    "meteor-swarm" => %w[fire bludgeoning],
  }.freeze

  attr_reader :level, :stats, :blast

  # @param path [CharacterSpell] - The selected path, linked to a catalog spell.
  # @param casting [SheetCasting] - Casting statistics for the same character.
  # @param abilities [SheetAbilities] - Ability modifier helper for the same character.
  def initialize(path, casting, abilities: SheetAbilities.new(path.character))
    @spell = path.spell
    @character = path.character
    @srd_key = SheetActions::Srd.key(@spell)
    @stats = casting.path_casting(path)
    @level = stats[:cast_at_level] || @spell.level
    @abilities = abilities
    if @srd_key == "eldritch-blast"
      @blast = EldritchBlast.new(@character.total_level, @abilities, SheetActions::Srd.feature_keys(@character))
    end
  end

  # @return [Hash, nil] - Resolved `{ dice:, type: }` damage roll, or nil when damage cannot be resolved.
  def damage
    data = @spell.data["damage"]
    return unless data

    type = damage_type(data)
    return unless type

    dice = if level.zero?
      scaled(data["damage_at_character_level"], @character.total_level)
    else
      scaled(data["damage_at_slot_level"], level)
    end
    return unless dice

    resolved = expression(dice, blast ? blast.damage_bonus : 0)
    { dice: resolved, type: type } if resolved
  end

  # @return [String, nil] - Complete damage phrase for Spells tab summaries, including beam/ray counts.
  def damage_summary
    return if SrdImporter::SUMMARIES.dig("spell", @srd_key, "omit_summary_damage")

    roll = damage
    return unless roll

    phrase = "#{roll[:dice]} #{roll[:type]}"
    return blast.damage_summary(phrase) if blast

    if (split = split_damage_summary(roll[:dice]))
      return split
    end

    if (offset, noun = PROJECTILES[@srd_key])
      count = level + offset
      word = SheetResources::NUMBER_WORDS[count] || count.to_s
      upcast = level > @spell.level ? " at #{level.ordinalize}" : ""
      return "#{word} #{noun.pluralize(count)}#{upcast}, #{phrase} each"
    end

    phrase
  end

  # @return [String, nil] - Complete hit point phrase for Play and spell summaries.
  def hit_point_summary
    dice = scaled(@spell.data["heal_at_slot_level"], level)
    return unless dice

    # The SRD stores temporary hit points in the healing table, but they never restore HP.
    if @srd_key == "false-life"
      resolved = expression(dice, 0)
      return resolved && "gives #{resolved} temporary hit points"
    end

    bonus = level.positive? && SheetActions::Srd.feature_keys(@character).include?("disciple-of-life") ? 2 + level : 0
    resolved = expression(dice, bonus)
    "heals #{resolved}" if resolved
  end

  # Each beam deals the same damage. The Spells tab can use the beam count on its own.
  class EldritchBlast
    attr_reader :damage_bonus, :beams

    # @param level [Integer] - Total character level across all classes.
    # @param abilities [SheetAbilities] - The caster's modifiers, independent of path overrides.
    # @param features [Array<String>] - SRD feature keys on this sheet.
    def initialize(level, abilities, features)
      @count = 1 + [ 5, 11, 17 ].count { |threshold| level >= threshold }
      @beams = "#{SheetResources::NUMBER_WORDS[@count]} #{"beam".pluralize(@count)}"
      @damage_bonus = abilities.modifier("cha") if features.include?("eldritch-invocation-agonizing-blast")
      @repelling = features.include?("eldritch-invocation-repelling-blast")
    end

    def summary
      @repelling ? "#{beams}, pushes 10 ft" : beams
    end

    # @param phrase [String] - Damage dice and type for one beam, such as `1d10+4 force`.
    # @return [String] - Spells tab beam damage phrase.
    def damage_summary(phrase)
      @count == 1 ? "#{beams}, #{phrase}" : "#{beams}, #{phrase} each"
    end
  end

  private

  def damage_type(data)
    type = data.dig("damage_type", "external_key")
    return type if type

    @character.alignment&.end_with?("_evil") ? "necrotic" : "radiant" if @srd_key == "spirit-guardians"
  end

  def split_damage_summary(dice)
    types = SPLIT_DAMAGE_TYPES[@srd_key]
    return unless types

    first, second = dice.split("+", 2)
    return unless second

    if @srd_key == "flame-strike" && level > @spell.level
      return "#{first} #{types[0]} + #{first} #{types[1]} + #{level - @spell.level}d6 #{types.join(" or ")}"
    end

    "#{first} #{types[0]} + #{second} #{types[1]}"
  end

  # Some tables only include levels at which the dice change.
  def scaled(table, level)
    table&.select { |key, _| key.to_i <= level }&.max_by { |key, _| key.to_i }&.last
  end

  def expression(dice, bonus)
    terms = dice.delete(" ").scan(/[+-]?[^+-]+/)
    return nil if terms.empty?

    flat = bonus.to_i
    rolls = []
    terms.each do |term|
      case term
      when /\A([+-]?)MOD\z/
        modifier = stats[:ability] && @abilities.modifier(stats[:ability])
        return nil unless modifier

        flat += $1 == "-" ? -modifier : modifier
      when /\A[+-]?\d+\z/
        flat += term.to_i
      else
        rolls << term
      end
    end
    return flat.to_s if rolls.empty?

    head = rolls.join.delete_prefix("+")
    flat.zero? ? head : head + format("%+d", flat)
  end
end
