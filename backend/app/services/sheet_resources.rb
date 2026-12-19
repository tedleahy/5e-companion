# Read-only resource derivation, ordering and summary lines for one character sheet.
class SheetResources
  # 5e SRD multiclass spell slot table indexed by effective caster level (1..20).
  MULTICLASS_SLOTS = [
    [ 2, 0, 0, 0, 0, 0, 0, 0, 0 ],
    [ 3, 0, 0, 0, 0, 0, 0, 0, 0 ],
    [ 4, 2, 0, 0, 0, 0, 0, 0, 0 ],
    [ 4, 3, 0, 0, 0, 0, 0, 0, 0 ],
    [ 4, 3, 2, 0, 0, 0, 0, 0, 0 ],
    [ 4, 3, 3, 0, 0, 0, 0, 0, 0 ],
    [ 4, 3, 3, 1, 0, 0, 0, 0, 0 ],
    [ 4, 3, 3, 2, 0, 0, 0, 0, 0 ],
    [ 4, 3, 3, 3, 1, 0, 0, 0, 0 ],
    [ 4, 3, 3, 3, 2, 0, 0, 0, 0 ],
    [ 4, 3, 3, 3, 2, 1, 0, 0, 0 ],
    [ 4, 3, 3, 3, 2, 1, 0, 0, 0 ],
    [ 4, 3, 3, 3, 2, 1, 1, 0, 0 ],
    [ 4, 3, 3, 3, 2, 1, 1, 0, 0 ],
    [ 4, 3, 3, 3, 2, 1, 1, 1, 0 ],
    [ 4, 3, 3, 3, 2, 1, 1, 1, 0 ],
    [ 4, 3, 3, 3, 2, 1, 1, 1, 1 ],
    [ 4, 3, 3, 3, 3, 1, 1, 1, 1 ],
    [ 4, 3, 3, 3, 3, 2, 1, 1, 1 ],
    [ 4, 3, 3, 3, 3, 2, 2, 1, 1 ],
  ].freeze

  CLASS_SPECIFIC_MAXIMUMS = {
    "action_surge" => "action_surges",
    "channel_divinity" => "channel_divinity_charges",
    "indomitable" => "indomitable_uses",
    "ki" => "ki_points",
    "rage" => "rage_count",
    "sorcery_points" => "sorcery_points",
  }.freeze

  FEATURE_PREFIXES = {
    "action_surge" => "action-surge",
    "arcane_recovery" => "arcane-recovery",
    "channel_divinity" => "channel-divinity",
    "dark_ones_own_luck" => "dark-ones-own-luck",
    "second_wind" => "second-wind",
  }.freeze

  NUMBER_WORDS = %w[zero one two three four five six seven eight nine ten].freeze
  REST_PHRASES = {
    "short_rest" => "short rest",
    "long_rest" => "long rest",
    "dawn" => "at dawn",
    "manual" => "refilled by hand",
  }.freeze

  # @param character [Character] - Character whose classes, features, spells and resources to read.
  # @param abilities [SheetAbilities] - Ability modifier helper for modifier-scaled resources.
  def initialize(character, abilities: SheetAbilities.new(character))
    @character = character
    @abilities = abilities
  end

  # @return [Array<Hash>] - Resources in sheet display order with derived maximums and summaries.
  def resources
    @resources ||= ordered_resources.map do |resource|
      kind = resource_kind(resource)
      level = slot_level(resource)
      maximum = effective_maximum(resource)
      {
        id: resource.id.to_s,
        kind: kind,
        name: resource.name,
        current: resource.current,
        maximum: maximum,
        reset_on: resource.reset_on,
        slot_level: level,
        summary: summary(resource, kind, maximum, level),
      }
    end
  end

  # @param resource [CharacterResource] - One resource row on the character.
  # @return [Integer, nil] - Effective maximum, preferring maximum_override over the derived rule.
  def effective_maximum(resource)
    resource.maximum_override.nil? ? derived_maximum(resource) : resource.maximum_override
  end

  # @param resource [CharacterResource] - One resource row on the character.
  # @return [Integer, nil] - Rule-derived maximum ignoring maximum_override, or nil if unknown.
  def derived_maximum(resource)
    klass = resource.character_class
    case resource_kind(resource)
    when "hit_dice" then klass&.level
    when "pact_magic" then pact_magic_entry(klass)&.last
    when "spell_slots" then spell_slot_maximum(slot_level(resource))
    else class_feature_maximum(resource.key, klass)
    end
  end

  # @param resource [CharacterResource] - One resource row on the character.
  # @return [Integer, nil] - Slot level for spell slots and Pact magic, otherwise nil.
  def slot_level(resource)
    case resource_kind(resource)
    when "spell_slots"
      resource.state["slot_level"] || resource.key.delete_prefix("spell_slot_").to_i.nonzero?
    when "pact_magic"
      pact_magic_entry(resource.character_class)&.first || resource.state["slot_level"]
    end
  end

  # @param character_class [CharacterClass] - A Warlock class row.
  # @return [Integer, nil] - Current Pact magic slot level (1..5), or nil if unavailable.
  def pact_magic_slot_level(character_class)
    pact_magic_entry(character_class)&.first
  end

  # @param character_class [CharacterClass] - A casting class row.
  # @return [Array<String>] - Resource ids spent by this class's casting card, in display order.
  def resource_ids_for_class(character_class)
    if pact_magic_class?(character_class)
      ordered_resources.select { |row| resource_kind(row) == "pact_magic" && row.character_class == character_class }
    else
      ordered_resources.select do |row|
        resource_kind(row) == "spell_slots" && (row.character_class.nil? || row.character_class == character_class)
      end
    end.map { |row| row.id.to_s }
  end

  # @param source_key [String] - Catalog source UUID from a grant origin.
  # @param external_key [String] - External key from a grant origin.
  # @return [Array<String>] - Resource ids carrying a matching origin, in display order.
  def resource_ids_for_origin(source_key, external_key)
    ordered_resources.select { |row| origin_matches?(row.origins, source_key, external_key) }
      .map { |row| row.id.to_s }
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Boolean] - Whether the class uses Warlock Pact magic instead of shared spell slots.
  def pact_magic_class?(character_class)
    srd_class?(character_class, "warlock")
  end

  private

  def ordered_resources
    @ordered_resources ||= @character.character_resources.each_with_index
      .sort_by { |resource, index| order_key(resource, index) }
      .map(&:first)
  end

  def order_key(resource, index)
    kind = resource_kind(resource)
    row_id = resource.id || Float::INFINITY
    class_pos = resource.character_class&.position || Float::INFINITY

    case kind
    when "spell_slots"
      [ 0, 0, slot_level(resource) || 0, class_pos, row_id, index ]
    when "pact_magic"
      [ 0, 1, class_pos, slot_level(resource) || 0, row_id, index ]
    when "hit_dice"
      [ 2, class_pos, row_id, index ]
    else
      if resource.character_class
        feature = matching_feature(resource)
        [ 1, feature&.position || Float::INFINITY, feature&.id || Float::INFINITY, row_id, index ]
      else
        [ 3, row_id, index ]
      end
    end
  end

  def resource_kind(resource)
    return "hit_dice" if resource.key == "hit_dice"
    return "pact_magic" if resource.key == "pact_magic"
    return "spell_slots" if resource.key.match?(/\Aspell_slot_[1-9]\z/) || resource.state["slot_level"]

    "other"
  end

  def spell_slot_maximum(level)
    return nil unless level && (1..9).cover?(level)

    casters = @character.character_classes.select do |klass|
      klass.catalog_class&.data&.key?("spellcasting") && !pact_magic_class?(klass)
    end
    return nil if casters.empty?

    if casters.one?
      row = level_row(casters.first)
      return row&.dig("spellcasting", "spell_slots_level_#{level}") || 0 if row

      return nil
    end

    effective_level = casters.sum { |klass| multiclass_caster_levels(klass) }
    return 0 unless effective_level.positive?

    MULTICLASS_SLOTS[[ effective_level, 20 ].min - 1][level - 1]
  end

  def multiclass_caster_levels(klass)
    start_level = klass.catalog_class.data.dig("spellcasting", "level")
    start_level == 1 ? klass.level : klass.level.div(2)
  end

  def pact_magic_entry(character_class)
    slots = level_row(character_class)&.dig("spellcasting")
    return nil unless slots

    (1..5).each do |level|
      count = slots["spell_slots_level_#{level}"]
      return [ level, count ] if count&.positive?
    end
    nil
  end

  def class_feature_maximum(key, klass)
    return nil unless klass

    if (field = CLASS_SPECIFIC_MAXIMUMS[key])
      value = class_specific(klass)&.dig(field)
      return value unless value.nil?
      return klass.level >= 3 ? 1 : 0 if key == "channel_divinity" && srd_class?(klass, "paladin")
    end

    if (match = /\Amystic_arcanum_([6-9])\z/.match(key))
      return class_specific(klass)&.dig("mystic_arcanum_level_#{match[1]}")
    end

    case key
    when "second_wind" then srd_class?(klass, "fighter") ? 1 : nil
    when "arcane_recovery" then srd_class?(klass, "wizard") ? 1 : nil
    when "dark_ones_own_luck" then srd_class?(klass, "warlock") ? (klass.level >= 6 ? 1 : 0) : nil
    when "lay_on_hands" then srd_class?(klass, "paladin") ? klass.level * 5 : nil
    when "wild_shape" then srd_class?(klass, "druid") ? (klass.level >= 2 ? 2 : 0) : nil
    when "bardic_inspiration"
      return nil unless srd_class?(klass, "bard")

      modifier = @abilities.modifier("cha")
      [ 1, modifier ].max if modifier
    end
  end

  def level_row(character_class)
    levels = character_class&.catalog_class&.data&.dig("levels")
    return nil unless levels.is_a?(Array) && character_class.level.positive?

    capped = [ character_class.level, 20 ].min
    levels.find { |row| row["level"] == capped }
  end

  def class_specific(character_class)
    level_row(character_class)&.dig("class_specific")
  end

  def srd_class?(character_class, external_key)
    catalog = character_class&.catalog_class
    catalog&.external_key == external_key && catalog.content_source&.reference_key == SrdImporter::SOURCE_KEY
  end

  def summary(resource, kind, maximum, level)
    return nil if kind == "spell_slots"

    rest = REST_PHRASES.fetch(resource.reset_on)
    case kind
    when "hit_dice"
      die = resource.state["hit_die"] || resource.character_class&.catalog_class&.hit_die
      die ? "d#{die}, half recovered on a long rest" : "Half recovered on a long rest"
    when "pact_magic"
      return nil unless maximum&.positive? && level

      "#{count_word(maximum).capitalize} #{ordinal(level)}-level #{maximum == 1 ? 'slot' : 'slots'}, #{rest}"
    else
      other_summary(resource, maximum, rest)
    end
  end

  def other_summary(resource, maximum, rest)
    case resource.key
    when "channel_divinity"
      "#{count_word(maximum).capitalize} #{maximum == 1 ? 'use' : 'uses'}, #{rest}" if maximum&.positive?
    when "action_surge"
      "#{count_word(maximum).capitalize} extra #{maximum == 1 ? 'action' : 'actions'}, #{rest}" if maximum&.positive?
    when "second_wind"
      "Heal 1d10+#{resource.character_class.level}, #{rest}" if resource.character_class
    when "dark_ones_own_luck"
      "Add 1d10, #{rest}"
    when "arcane_recovery"
      budget = class_specific(resource.character_class)&.dig("arcane_recovery_levels") ||
        (resource.character_class && (resource.character_class.level + 1).div(2))
      return nil unless budget&.positive?

      "Up to #{count_word(budget)} slot #{budget == 1 ? 'level' : 'levels'} after a short rest, once per #{rest}"
    else
      return "Stored levels, #{rest}" if ring_of_spell_storing?(resource)
      return linked_spell_summary(resource, maximum, rest) if linked_spell_summary(resource, maximum, rest)

      manual_feature_description(resource)
    end
  end

  def ring_of_spell_storing?(resource)
    resource.key == "ring_of_spell_storing" ||
      Array(resource.origins).any? { |origin| origin.deep_stringify_keys.dig("source", "external_key") == "magic-items/ring-of-spell-storing" }
  end

  def linked_spell_summary(resource, maximum, rest)
    return nil unless maximum&.positive? && resource.reset_on != "manual"

    origin_pair = primary_origin_pair(resource.origins)
    return nil unless origin_pair

    spells = @character.character_spells.select do |spell|
      spell.character_class.nil? &&
        (spell.spell&.level || spell.level).to_i.positive? &&
        origin_matches?(spell.origins, *origin_pair)
    end
    return nil unless spells.one?

    frequency = maximum == 1 ? "once" : "#{count_word(maximum)} times"
    "#{spells.first.name} #{frequency}, #{rest}"
  end

  def manual_feature_description(resource)
    return nil unless resource.character_class

    feature = matching_feature(resource)
    feature.description if feature && feature.feature_id.nil? && feature.trait_id.nil? && feature.description.present?
  end

  def matching_feature(resource)
    prefix = FEATURE_PREFIXES[resource.key]
    @character.character_features.find do |row|
      (prefix && row.feature&.external_key&.start_with?(prefix)) ||
        row.name.casecmp?(resource.name)
    end
  end

  def primary_origin_pair(origins)
    source = Array(origins).first&.deep_stringify_keys&.dig("source")
    return nil unless source && source["source_key"] && source["external_key"]

    [ source["source_key"], source["external_key"] ]
  end

  def origin_matches?(origins, source_key, external_key)
    Array(origins).any? do |origin|
      source = origin.deep_stringify_keys["source"]
      source && source["source_key"] == source_key && source["external_key"] == external_key
    end
  end

  def count_word(count)
    NUMBER_WORDS[count] || count.to_s
  end

  def ordinal(level)
    case level
    when 1 then "1st"
    when 2 then "2nd"
    when 3 then "3rd"
    else "#{level}th"
    end
  end
end
