# Read-only resource derivation, ordering and summary lines for one character sheet.
class SheetResources
  # 5e SRD multiclass spell slot table indexed by effective caster level (1..20).
  MULTICLASS_SLOTS = [
    [ 2, 0, 0, 0, 0, 0, 0, 0, 0 ], [ 3, 0, 0, 0, 0, 0, 0, 0, 0 ], [ 4, 2, 0, 0, 0, 0, 0, 0, 0 ],
    [ 4, 3, 0, 0, 0, 0, 0, 0, 0 ], [ 4, 3, 2, 0, 0, 0, 0, 0, 0 ], [ 4, 3, 3, 0, 0, 0, 0, 0, 0 ],
    [ 4, 3, 3, 1, 0, 0, 0, 0, 0 ], [ 4, 3, 3, 2, 0, 0, 0, 0, 0 ], [ 4, 3, 3, 3, 1, 0, 0, 0, 0 ],
    [ 4, 3, 3, 3, 2, 0, 0, 0, 0 ], [ 4, 3, 3, 3, 2, 1, 0, 0, 0 ], [ 4, 3, 3, 3, 2, 1, 0, 0, 0 ],
    [ 4, 3, 3, 3, 2, 1, 1, 0, 0 ], [ 4, 3, 3, 3, 2, 1, 1, 0, 0 ], [ 4, 3, 3, 3, 2, 1, 1, 1, 0 ],
    [ 4, 3, 3, 3, 2, 1, 1, 1, 0 ], [ 4, 3, 3, 3, 2, 1, 1, 1, 1 ], [ 4, 3, 3, 3, 3, 1, 1, 1, 1 ],
    [ 4, 3, 3, 3, 3, 2, 1, 1, 1 ], [ 4, 3, 3, 3, 3, 2, 2, 1, 1 ],
  ].freeze

  CLASS_SPECIFIC_MAXIMUMS = {
    "action_surge" => "action_surges", "channel_divinity" => "channel_divinity_charges",
    "indomitable" => "indomitable_uses", "ki" => "ki_points",
    "rage" => "rage_count", "sorcery_points" => "sorcery_points",
    "mystic_arcanum_6" => "mystic_arcanum_level_6", "mystic_arcanum_7" => "mystic_arcanum_level_7",
    "mystic_arcanum_8" => "mystic_arcanum_level_8", "mystic_arcanum_9" => "mystic_arcanum_level_9",
  }.freeze

  # The bundled SRD's count for level-20 Rage, which has no limit.
  UNLIMITED = 9999

  REST_PHRASES = {
    "short_rest" => "short rest", "long_rest" => "long rest",
    "dawn" => "at dawn", "manual" => "refilled by hand",
  }.freeze

  # @param character [Character] - Character whose classes, features, spells and resources to read.
  # @param abilities [SheetAbilities] - Ability modifier helper for modifier-scaled resources.
  def initialize(character, abilities: SheetAbilities.new(character))
    @character = character
    @abilities = abilities
  end

  # @return [Array<Hash>] - Resources in sheet display order with derived maximums and summaries. The
  #   maximum is nil both when it's unknown and when unlimited is true.
  def resources
    @resources ||= ordered_resources.map do |resource|
      kind = resource_kind(resource)
      level = slot_level(resource)
      maximum = resource.maximum_override || derived_maximum(resource)
      unlimited = resource.key == "rage" && resource.maximum_override.nil? && maximum == UNLIMITED
      maximum = nil if unlimited
      { id: resource.id.to_s, kind: kind, name: resource.name, current: resource.current, maximum: maximum,
        unlimited: unlimited, reset_on: kind == "hit_dice" ? "long_rest" : resource.reset_on, slot_level: level,
        summary: summary(resource, kind, maximum, level), }
    end
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Integer, nil] - Current Pact magic slot level (1..5), or nil for any class but the SRD Warlock.
  def pact_magic_slot_level(character_class)
    pact_magic_entry(character_class)&.first if pact_magic_class?(character_class)
  end

  # @param character_class [CharacterClass] - A casting class row.
  # @return [Array<String>] - Resource ids spent by this class's casting card, in display order.
  def resource_ids_for_class(character_class)
    kind = pact_magic_class?(character_class) ? "pact_magic" : "spell_slots"
    # Shared spell slots have no class. A Pact magic pool always belongs to one.
    owners = kind == "spell_slots" ? [ nil, character_class ] : [ character_class ]
    ordered_resources.select { |row| resource_kind(row) == kind && owners.include?(row.character_class) }
      .map { |row| row.id.to_s }
  end

  # @param origins [Array<Hash>] - A spell's origins. Only the first, its primary origin, is used.
  # @return [Array<String>] - Resource ids carrying that origin, in display order.
  def resource_ids_for_origin(origins)
    identity = origin_identity(origins.first)
    return [] unless identity

    ordered_resources.select { |row| origin_matches?(row, identity) }.map { |row| row.id.to_s }
  end

  # @param origin [Hash, nil] - One origin entry from a spell or resource row.
  # @return [Array<String>, nil] - [kind, content_type, source_key, external_key], or nil without a source.
  def origin_identity(origin)
    source = origin&.dig("source")
    [ origin["kind"], *source.values_at("content_type", "source_key", "external_key") ] if source
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Boolean] - Whether the class uses Warlock Pact magic instead of shared spell slots.
  def pact_magic_class?(character_class)
    srd_class_key(character_class) == "warlock"
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [String, nil] - SRD catalog key such as wizard, or nil for manual and homebrew classes.
  def srd_class_key(character_class)
    catalog = character_class&.catalog_class
    catalog.external_key if catalog&.content_source&.reference_key == SrdImporter::SOURCE_KEY
  end

  # @param srd_key [String] - SRD class key such as fighter.
  # @return [CharacterClass, nil] - The character's class row for that SRD class, or nil without one.
  def srd_class(srd_key)
    @srd_classes ||= @character.character_classes.index_by { |klass| srd_class_key(klass) }
    @srd_classes[srd_key]
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Hash, nil] - The catalog level-table row for the class's current level, capped at 20.
  def level_row(character_class)
    levels = character_class&.catalog_class&.data&.dig("levels")
    levels&.find { |row| row["level"] == [ character_class.level, 20 ].min }
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Hash, nil] - Class-specific counts at the current level, such as `action_surges`.
  def class_specific(character_class)
    level_row(character_class)&.dig("class_specific")
  end

  # @param key [String] - Resource key, such as pact_magic or channel_divinity.
  # @param klass [CharacterClass, nil] - The class row that owns the resource.
  # @return [Integer, nil] - Uses per rest from the class table alone, ignoring any maximum override.
  def class_maximum(key, klass)
    key == "pact_magic" ? pact_magic_entry(klass)&.last : class_feature_maximum(key, klass)
  end

  # @param klass [CharacterClass, nil] - The Wizard row, or a manual class carrying Arcane recovery.
  # @return [Integer, nil] - Slot levels Arcane recovery restores: half the level, rounded up.
  def arcane_recovery_levels(klass)
    class_specific(klass)&.dig("arcane_recovery_levels") || (klass && (klass.level + 1).div(2))
  end

  # Resources pass a pool's own maximum and rest. The Character tab passes the class table's, so a
  # maximum override on Resources doesn't change the rule text.
  #
  # @param key [String] - pact_magic, channel_divinity, action_surge or second_wind.
  # @param klass [CharacterClass, nil] - The class row that owns the feature.
  # @param maximum [Integer, nil] - Uses per rest. Nil or zero means unknown.
  # @param rest [String] - Rest phrase that ends the line, such as `short rest`.
  # @param level [Integer, nil] - Pact magic slot level. Other keys ignore it.
  # @return [String, nil] - Such as `Two 3rd-level slots, short rest`, or nil when the numbers are unknown.
  def class_feature_line(key, klass, maximum:, rest:, level: nil)
    uses = maximum if maximum&.positive?
    case key
    when "pact_magic" then SheetText.uses_line(uses, "#{level.ordinalize}-level slot", rest) if uses && level
    when "channel_divinity" then SheetText.uses_line(uses, "use", rest) if uses
    when "action_surge" then SheetText.uses_line(uses, "extra action", rest) if uses
    when "second_wind" then "Heal 1d10+#{klass.level}, #{rest}" if klass
    end
  end

  private

  def ordered_resources
    @ordered_resources ||= @character.character_resources.sort_by { |resource| [ *order_key(resource), resource.id ] }
  end

  def order_key(resource)
    class_position = resource.character_class&.position || Float::INFINITY
    case resource_kind(resource)
    when "spell_slots" then [ 0, slot_level(resource), class_position ]
    when "pact_magic" then [ 1, class_position ]
    when "hit_dice" then [ 3, class_position ]
    else resource.character_class ? [ 2, matching_feature(resource)&.position || Float::INFINITY ] : [ 4 ]
    end
  end

  def resource_kind(resource)
    return resource.key if %w[hit_dice pact_magic].include?(resource.key)

    resource.key.match?(/\Aspell_slot_[1-9]\z/) || resource.state["slot_level"] ? "spell_slots" : "other"
  end

  def slot_level(resource)
    case resource_kind(resource)
    when "spell_slots" then resource.state["slot_level"] || resource.key.delete_prefix("spell_slot_").to_i
    when "pact_magic" then pact_magic_entry(resource.character_class)&.first || resource.state["slot_level"]
    end
  end

  def derived_maximum(resource)
    klass = resource.character_class
    case resource_kind(resource)
    when "hit_dice" then klass&.level
    when "spell_slots" then spell_slot_maximum(slot_level(resource))
    else class_maximum(resource.key, klass)
    end
  end

  def spell_slot_maximum(level)
    return nil unless level.positive?

    casters = @character.character_classes.select do |klass|
      klass.catalog_class&.data&.key?("spellcasting") && !pact_magic_class?(klass)
    end
    return nil if casters.empty?

    # Only classes that have unlocked Spellcasting participate in multiclass slot combining.
    active = casters.select { |klass| klass.level >= casting_start(klass).to_i }
    if active.one?
      row = level_row(active.first)
      return row && (row.dig("spellcasting", "spell_slots_level_#{level}") || 0)
    end

    effective_level = active.sum { |klass| casting_start(klass) == 1 ? klass.level : klass.level.div(2) }
    effective_level.positive? ? MULTICLASS_SLOTS[[ effective_level, 20 ].min - 1][level - 1] : 0
  end

  def casting_start(klass)
    klass.catalog_class.data.dig("spellcasting", "level")
  end

  def pact_magic_entry(character_class)
    slots = level_row(character_class)&.dig("spellcasting") || {}
    (1..5).map { |level| [ level, slots["spell_slots_level_#{level}"] ] }.find { |_, count| count&.positive? }
  end

  def class_feature_maximum(key, klass)
    return nil unless klass

    value = class_specific(klass)&.dig(CLASS_SPECIFIC_MAXIMUMS[key])
    return value if value

    case [ srd_class_key(klass), key ]
    when [ "fighter", "second_wind" ], [ "wizard", "arcane_recovery" ] then 1
    when [ "paladin", "channel_divinity" ] then klass.level >= 3 ? 1 : 0
    when [ "warlock", "dark_ones_own_luck" ] then klass.level >= 6 ? 1 : 0
    when [ "druid", "wild_shape" ] then klass.level >= 2 ? 2 : 0
    when [ "paladin", "lay_on_hands" ] then klass.level * 5
    when [ "bard", "bardic_inspiration" ] then @abilities.modifier("cha").clamp(1..)
    end
  end

  def summary(resource, kind, maximum, level)
    rest = REST_PHRASES.fetch(resource.reset_on)
    klass = resource.character_class
    uses = maximum if maximum&.positive?
    key = kind == "other" ? resource.key : kind
    case key
    when "spell_slots" then nil
    when "pact_magic", "channel_divinity", "action_surge", "second_wind"
      class_feature_line(key, klass, maximum: maximum, rest: rest, level: level)
    when "hit_dice"
      die = resource.state["hit_die"] || klass&.catalog_class&.hit_die
      die ? "d#{die}, half recovered on a long rest" : "Half recovered on a long rest"
    when "dark_ones_own_luck" then "Add 1d10, #{rest}"
    when "arcane_recovery"
      budget = arcane_recovery_levels(klass)
      "Up to #{SheetText.quantity(budget, "slot level")} after a short rest, once per #{rest}" if budget&.positive?
    else
      manifest_summary(resource, rest) || linked_spell_summary(resource, uses, rest) || manual_feature_description(resource)
    end
  end

  def manifest_summary(resource, rest)
    line = resource.origins.filter_map do |origin|
      _, type, source_key, key = origin_identity(origin)
      SheetActions::Srd.manifest(type, key)["resource_summary"] if source_key == SrdImporter::SOURCE_KEY
    end.first
    "#{line}, #{rest}" if line
  end

  def linked_spell_summary(resource, uses, rest)
    identity = origin_identity(resource.origins.first)
    return nil unless uses && identity && resource.reset_on != "manual"

    spells = @character.character_spells.select do |spell|
      spell.character_class.nil? && (spell.spell&.level || spell.level).to_i.positive? && origin_matches?(spell, identity)
    end
    "#{spells.first.name} #{uses == 1 ? "once" : "#{SheetText.count_word(uses)} times"}, #{rest}" if spells.one?
  end

  def manual_feature_description(resource)
    feature = matching_feature(resource) if resource.character_class
    feature.description.presence if feature && feature.feature_id.nil? && feature.trait_id.nil?
  end

  def matching_feature(resource)
    # SRD feature keys can add a level, count, die or challenge rating to the resource key, such as
    # action-surge-1-use. Any other ending is a different feature, such as ki-empowered-strikes for ki.
    srd_key = /\A#{Regexp.escape(resource.key.dasherize)}(th-level|-(\d|d\d|cr-).*)?\z/
    @character.character_features.select do |row|
      row.name.casecmp?(resource.name) || (row.feature&.external_key&.match?(srd_key) &&
        row.feature.content_source.reference_key == SrdImporter::SOURCE_KEY)
      # Only class resources get here, so a class or subclass feature beats a manual one with the same name.
    end.min_by { |row| [ %w[class subclass].include?(row.origins.first&.dig("kind")) ? 0 : 1, row.position, row.id ] }
  end

  def origin_matches?(row, identity)
    row.origins.any? { |origin| origin_identity(origin) == identity }
  end
end
