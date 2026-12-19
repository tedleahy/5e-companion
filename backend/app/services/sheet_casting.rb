# Read-only spellcasting source and per-path casting statistics for one character sheet.
class SheetCasting
  FULL_PREPARERS = %w[cleric druid wizard].freeze
  HALF_PREPARERS = %w[paladin].freeze
  ORIGIN_KINDS = {
    "feat" => [ "feature", "Feat" ],
    "feature" => [ "feature", "Feature" ],
    "race" => [ "race", "Trait" ],
    "subrace" => [ "race", "Trait" ],
    "item" => [ "item", "Item" ],
  }.freeze

  # @param character [Character] - Character whose classes, spells and resources to inspect.
  # @param abilities [SheetAbilities] - Ability modifier and proficiency helper.
  # @param resources [SheetResources] - Ordered resource helper for linking slot and feat pools.
  def initialize(character, abilities: SheetAbilities.new(character),
    resources: SheetResources.new(character, abilities: abilities))
    @character = character
    @abilities = abilities
    @resources = resources
  end

  # @return [Array<Hash>] - Casting cards in display order: class cards first, then non-class origins.
  def spellcasting
    @spellcasting ||= class_entries.map(&:last) + non_class_entries.map(&:last)
  end

  # @param character_spell [CharacterSpell] - One spell access path on the character.
  # @return [String, nil] - The casting card id this path uses, or nil for fixed-number paths.
  def casting_source_id(character_spell)
    if character_spell.character_class
      class_cards_by_key[class_key(character_spell.character_class)]&.dig(:id)
    elsif effective_non_class_ability(character_spell)
      non_class_cards_by_key[non_class_group_key(character_spell)]&.dig(:id)
    end
  end

  # @param character_spell [CharacterSpell] - One spell access path on the character.
  # @return [Hash] - Effective ability, save DC, attack bonus, cast_at_level and uses_resource_id.
  def path_casting(character_spell)
    class_card = character_spell.character_class && class_cards_by_key[class_key(character_spell.character_class)]
    ability = character_spell.spellcasting_ability_override ||
      character_spell.spellcasting_ability ||
      class_card&.dig(:ability)

    {
      ability: ability,
      save_dc: path_stat(character_spell, class_card, ability, :save_dc,
        character_spell.spell_save_dc, character_spell.spell_save_dc_override),
      attack_bonus: path_stat(character_spell, class_card, ability, :attack_bonus,
        character_spell.spell_attack_bonus, character_spell.spell_attack_bonus_override),
      cast_at_level: effective_cast_at_level(character_spell),
      uses_resource_id: uses_resource_id(character_spell),
    }
  end

  private

  def class_cards_by_key
    @class_cards_by_key ||= class_entries.to_h
  end

  def non_class_cards_by_key
    @non_class_cards_by_key ||= non_class_entries.to_h
  end

  def class_entries
    @class_entries ||= @character.character_classes
      .sort_by { |klass| [ klass.position, klass.id || Float::INFINITY ] }
      .filter_map do |klass|
        next unless class_casts?(klass)

        [ class_key(klass), build_class_card(klass) ]
      end
  end

  def class_casts?(klass)
    catalog_casting_active?(klass) ||
      klass.spellcasting_ability_override.present? ||
      !klass.spell_save_dc_override.nil? ||
      !klass.spell_attack_bonus_override.nil? ||
      spells_for_class(klass).any?
  end

  def catalog_casting_active?(klass)
    casting = klass.catalog_class&.data&.dig("spellcasting")
    casting.is_a?(Hash) && klass.level >= casting.fetch("level", 1)
  end

  def build_class_card(klass)
    pact = @resources.pact_magic_class?(klass)
    ability = klass.spellcasting_ability_override ||
      klass.catalog_class&.data&.dig("spellcasting", "spellcasting_ability", "external_key")

    {
      id: "class-#{class_key(klass)}",
      kind: "class",
      name: pact ? "Pact magic" : klass.name,
      detail: pact ? "#{klass.name} #{klass.level}" : "Level #{klass.level}",
      ability: ability,
      save_dc: derived_value(calculated_save_dc(ability), klass.spell_save_dc_override),
      attack_bonus: derived_value(calculated_attack_bonus(ability), klass.spell_attack_bonus_override),
      preparation: class_preparation(klass, ability),
      resource_ids: @resources.resource_ids_for_class(klass),
    }
  end

  def class_preparation(klass, ability)
    catalog = klass.catalog_class
    return nil unless catalog&.content_source&.reference_key == SrdImporter::SOURCE_KEY

    key = catalog.external_key
    return nil unless FULL_PREPARERS.include?(key) || HALF_PREPARERS.include?(key)

    levelled = spells_for_class(klass).select { |spell| spell_level(spell).to_i.positive? }
    always_prepared = levelled.count { |spell| spell.roles.include?("always_prepared") }
    prepared = levelled.count { |spell| spell.prepared && !spell.roles.include?("always_prepared") }
    modifier = ability && @abilities.modifier(ability)
    limit = if modifier
      base = HALF_PREPARERS.include?(key) ? klass.level.div(2) : klass.level
      [ 1, base + modifier ].max
    end

    { prepared: prepared, limit: limit, always_prepared: always_prepared }
  end

  def non_class_entries
    @non_class_entries ||= begin
      ability_spells = @character.character_spells.each_with_index
        .select { |spell, _| spell.character_class.nil? && effective_non_class_ability(spell) }
        .sort_by { |spell, index| [ spell.id || Float::INFINITY, index ] }
        .map(&:first)

      ability_spells.group_by { |spell| non_class_group_key(spell) }.each_with_index.map do |(group_key, spells), index|
        [ group_key, build_non_class_card(spells, index) ]
      end
    end
  end

  def build_non_class_card(spells, index)
    first = spells.first
    origin = primary_origin(first)
    kind, detail = ORIGIN_KINDS.fetch(origin&.dig("kind"), [ "manual", "Manual" ])
    source = origin&.dig("source")
    ability = first.spellcasting_ability || first.spellcasting_ability_override
    resource_ids = if source && source["source_key"] && source["external_key"]
      @resources.resource_ids_for_origin(source["source_key"], source["external_key"])
    else
      []
    end

    {
      id: "origin-#{index + 1}",
      kind: kind,
      name: source&.dig("name") || first.name,
      detail: detail,
      ability: ability,
      save_dc: derived_value(calculated_save_dc(ability), nil),
      attack_bonus: derived_value(calculated_attack_bonus(ability), nil),
      preparation: nil,
      resource_ids: resource_ids,
    }
  end

  def path_stat(spell, class_card, ability, stat, fixed_value, override)
    if !fixed_value.nil?
      derived_value(fixed_value, override)
    elsif spell.spellcasting_ability_override
      derived_value(calculated_stat(stat, ability), override)
    elsif class_card
      override.nil? ? class_card[stat] : derived_value(class_card.dig(stat, :value), override)
    else
      derived_value(calculated_stat(stat, ability), override)
    end
  end

  def effective_cast_at_level(spell)
    return spell.cast_at_level if spell.cast_at_level

    klass = spell.character_class
    return nil unless klass && @resources.pact_magic_class?(klass) && spell_level(spell).to_i.positive?

    @resources.pact_magic_slot_level(klass)
  end

  def uses_resource_id(spell)
    return nil unless spell.character_class.nil? && spell_level(spell).to_i.positive?

    source = primary_origin(spell)&.dig("source")
    return nil unless source && source["source_key"] && source["external_key"]

    @resources.resource_ids_for_origin(source["source_key"], source["external_key"]).first
  end

  def calculated_stat(stat, ability)
    stat == :save_dc ? calculated_save_dc(ability) : calculated_attack_bonus(ability)
  end

  def calculated_save_dc(ability)
    attack = calculated_attack_bonus(ability)
    8 + attack if attack
  end

  def calculated_attack_bonus(ability)
    return nil unless ability

    modifier = @abilities.modifier(ability)
    proficiency = @abilities.proficiency_bonus
    proficiency + modifier if modifier && proficiency
  end

  def derived_value(calculated, override)
    { value: override.nil? ? calculated : override, calculated: calculated, override: override }
  end

  def spells_for_class(klass)
    target = class_key(klass)
    @character.character_spells.select { |spell| spell.character_class && class_key(spell.character_class) == target }
  end

  def effective_non_class_ability(spell)
    spell.spellcasting_ability_override || spell.spellcasting_ability
  end

  def non_class_group_key(spell)
    origin = primary_origin(spell)
    source = origin&.dig("source")
    if source && source["source_key"] && source["external_key"]
      [ origin["kind"], source["source_key"], source["external_key"] ]
    else
      [ "manual", spell.access_key ]
    end
  end

  def primary_origin(spell)
    Array(spell.origins).first&.deep_stringify_keys
  end

  def spell_level(spell)
    spell.spell&.level || spell.level
  end

  # Persisted classes compare by database id across associations; unsaved test rows fall back to object_id.
  def class_key(klass)
    klass.id || klass.object_id
  end
end
