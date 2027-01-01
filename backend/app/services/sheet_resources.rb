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

  # @param sheet [CharacterSheet] - The sheet read whose classes, features, spells and resources to use.
  def initialize(sheet)
    @character = sheet.character
    @abilities = sheet.abilities
    @classes = sheet.classes
  end

  # @return [Array<Hash>] - Resources in sheet display order with derived maximums and summaries. The
  #   maximum is nil both when it's unknown and when unlimited is true.
  def resources
    @resources ||= ordered_resources.map do |resource|
      kind = resource_kind(resource)
      level = slot_level(resource)
      maximum = maximums.fetch(resource)
      unlimited = resource.key == "rage" && resource.maximum_override.nil? && maximum == UNLIMITED
      maximum = nil if unlimited
      { id: resource.id.to_s, kind: kind, name: resource.name, current: resource.current, maximum: maximum,
        unlimited: unlimited, reset_on: kind == "hit_dice" ? "long_rest" : resource.reset_on, slot_level: level,
        summary: summary(resource, kind, maximum, level), }
    end
  end

  # Several classes can each keep a pool with the same key, such as a second Portent pool.
  #
  # @param key [String] - Resource key, such as second_wind or portent.
  # @param owner [CharacterClass, nil] - The class that owns the pool, or nil for a pool without a class.
  # @return [Hash, nil] - That pool's row from `resources`, or nil when the owner has none.
  def pool(key, owner)
    resource = ordered_resources.find { |row| row.key == key && row.character_class == owner }
    resources.find { |row| row[:id] == resource.id.to_s } if resource
  end

  # A feature can be saved without a tracker. Only a known zero rules out its action.
  def disabled_pool?(key, owner)
    maximums.any? { |row, maximum| maximum == 0 && row.key == key && row.character_class == owner }
  end

  # @param resource [CharacterResource] - A hit dice pool.
  # @return [Integer, nil] - Sides per die, or nil when nothing says.
  def hit_die(resource)
    resource.state["hit_die"] || resource.character_class&.catalog_class&.hit_die
  end

  # @param resource [CharacterResource] - Any pool. Only one from an SRD grant has a manifest entry.
  # @param field [String] - resource_summary or resource_refill, from config/srd/summaries.yml.
  # @return [String, nil] - That line for what granted the pool.
  def manifest_line(resource, field)
    resource.origins.filter_map do |origin|
      _, type, source_key, key = origin_identity(origin)
      Srd.manifest(type, key)[field] if source_key == SrdImporter::SOURCE_KEY
    end.first
  end

  # @param character_class [CharacterClass] - A casting class row.
  # @return [Array<String>] - Resource ids spent by this class's casting card, in display order.
  def resource_ids_for_class(character_class)
    kind = @classes.pact_magic_class?(character_class) ? "pact_magic" : "spell_slots"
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

  # A grant with no pool is different from one whose only pools have been disabled.
  def disabled_origin?(origins)
    identity = origin_identity(origins.first)
    return false unless identity

    maximums.any? { |row, maximum| maximum == 0 && origin_matches?(row, identity) } &&
      resource_ids_for_origin(origins).empty?
  end

  # @param origin [Hash, nil] - One origin entry from a spell or resource row.
  # @return [Array<String>, nil] - [kind, content_type, source_key, external_key], or nil without a source.
  def origin_identity(origin)
    source = origin&.dig("source")
    [ origin["kind"], *source.values_at("content_type", "source_key", "external_key") ] if source
  end

  # @param key [String] - Resource key, such as pact_magic or channel_divinity.
  # @param klass [CharacterClass, nil] - The class row that owns the resource.
  # @return [Integer, nil] - Uses per rest from the class table alone, ignoring any maximum override.
  def class_maximum(key, klass)
    return nil unless klass
    return @classes.pact_magic_entry(klass)&.last if key == "pact_magic"

    value = @classes.class_specific(klass)&.dig(CLASS_SPECIFIC_MAXIMUMS[key])
    return value if value

    case [ @classes.srd_class_key(klass), key ]
    when [ "fighter", "second_wind" ], [ "wizard", "arcane_recovery" ] then 1
    when [ "paladin", "channel_divinity" ] then klass.level >= 3 ? 1 : 0
    when [ "warlock", "dark_ones_own_luck" ] then klass.level >= 6 ? 1 : 0
    when [ "druid", "wild_shape" ] then klass.level >= 2 ? 2 : 0
    when [ "paladin", "lay_on_hands" ] then klass.level * 5
    when [ "bard", "bardic_inspiration" ] then @abilities.modifier("cha").clamp(1..)
    end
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

  # Filter before building resource links and summaries so a saved count can't leak into another
  # tab after a level change. Spent pools and pools with an unknown maximum still belong on the sheet.
  def ordered_resources
    @ordered_resources ||= maximums.reject { |_, maximum| maximum == 0 }.keys
      .sort_by { |resource| [ *order_key(resource), resource.id ] }
  end

  def maximums
    @maximums ||= @character.character_resources.index_with do |resource|
      resource.maximum_override || derived_maximum(resource)
    end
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
    when "pact_magic" then @classes.pact_magic_entry(resource.character_class)&.first || resource.state["slot_level"]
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
      klass.catalog_class&.data&.key?("spellcasting") && !@classes.pact_magic_class?(klass)
    end
    return nil if casters.empty?

    # Only classes that have unlocked Spellcasting participate in multiclass slot combining.
    active = casters.select { |klass| klass.level >= casting_start(klass).to_i }
    if active.one?
      row = @classes.level_row(active.first)
      return row && (row.dig("spellcasting", "spell_slots_level_#{level}") || 0)
    end

    effective_level = active.sum { |klass| casting_start(klass) == 1 ? klass.level : klass.level.div(2) }
    effective_level.positive? ? MULTICLASS_SLOTS[[ effective_level, 20 ].min - 1][level - 1] : 0
  end

  def casting_start(klass)
    klass.catalog_class.data.dig("spellcasting", "level")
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
      die = hit_die(resource)
      die ? "d#{die}, half recovered on a long rest" : "Half recovered on a long rest"
    when "dark_ones_own_luck" then "Add 1d10, #{rest}"
    when "arcane_recovery"
      budget = @classes.arcane_recovery_levels(klass)
      "Up to #{SheetText.quantity(budget, "slot level")} after a short rest, once per #{rest}" if budget&.positive?
    else
      manifest_summary(resource, rest) || linked_spell_summary(resource, uses, rest) || manual_feature_description(resource)
    end
  end

  def manifest_summary(resource, rest)
    line = manifest_line(resource, "resource_summary")
    "#{line}, #{rest}" if line
  end

  def linked_spell_summary(resource, uses, rest)
    identity = origin_identity(resource.origins.first)
    return nil unless uses && identity && resource.reset_on != "manual"

    spells = @character.character_spells.select do |spell|
      spell.character_class.nil? && spell.effective_level.to_i.positive? && origin_matches?(spell, identity)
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
      row.name.casecmp?(resource.name) || Srd.key(row.feature)&.match?(srd_key)
      # Only class resources get here, so a class or subclass feature beats a manual one with the same name.
    end.min_by { |row| [ %w[class subclass].include?(row.origins.first&.dig("kind")) ? 0 : 1, row.position, row.id ] }
  end

  def origin_matches?(row, identity)
    row.origins.any? { |origin| origin_identity(origin) == identity }
  end
end
