# Read-only spellcasting source and per-path casting statistics for one character sheet.
class SheetCasting
  # How many class levels add one spell to each preparing class's limit.
  LEVELS_PER_PREPARED_SPELL = { "cleric" => 1, "druid" => 1, "wizard" => 1, "paladin" => 2 }.freeze
  ORIGIN_KINDS = {
    "feat" => [ "feature", "Feat" ], "feature" => [ "feature", "Feature" ],
    "race" => [ "race", "Trait" ], "subrace" => [ "race", "Trait" ],
    "item" => [ "item", "Item" ],
  }.freeze

  # @param sheet [CharacterSheet] - The sheet read whose classes, spells, abilities and resources to use.
  def initialize(sheet)
    @sheet = sheet
    @character = sheet.character
    @abilities = sheet.abilities
    @classes = sheet.classes
    @resources = sheet.resources
  end

  # A disabled feat or item pool removes only the paths that spend it. Keep a spell already
  # being sustained so concentration and recurring actions still point to its path.
  def spell_paths
    @spell_paths ||= begin
      active = @sheet.concentration_effect&.source_character_spell_id
      @character.character_spells.reject do |path|
        !(active && path.id == active) && uses_origin_pool?(path) && @resources.disabled_origin?(path.origins)
      end.sort_by(&:id)
    end
  end

  # @return [Array<Hash>] - Casting cards in display order: class cards first, then non-class origins.
  def spellcasting
    class_cards.values + non_class_cards.values
  end

  # @param spell [CharacterSpell] - One spell access path on the character.
  # @return [String, nil] - The casting card id this path uses, or nil for fixed-number paths.
  def casting_source_id(spell)
    if spell.character_class
      class_cards.dig(spell.character_class, :id)
    elsif own_ability(spell)
      non_class_cards.dig(origin_key(spell), :id)
    end
  end

  # @param spell [CharacterSpell] - One spell access path on the character.
  # @return [Hash] - Effective ability, save DC, attack bonus, cast_at_level and uses_resource_id.
  def path_casting(spell)
    (@path_casting ||= {})[spell] ||= begin
      ability = own_ability(spell) || class_cards.dig(spell.character_class, :ability)
      {
        ability: ability,
        save_dc: path_stat(spell, ability, "spell_save_dc", 8),
        attack_bonus: path_stat(spell, ability, "spell_attack_bonus", 0),
        cast_at_level: cast_at_level(spell),
        uses_resource_id: uses_resource_id(spell),
      }
    end
  end

  private

  def class_cards
    @class_cards ||= @character.character_classes.sort_by(&:position)
      .select { |klass| class_casts?(klass) }.index_with { |klass| build_class_card(klass) }
  end

  def class_casts?(klass)
    casting = klass.catalog_class&.data&.dig("spellcasting")
    (casting && klass.level >= casting.fetch("level", 1)) || klass.spellcasting_ability_override ||
      klass.spell_save_dc_override || klass.spell_attack_bonus_override || spells_for_class(klass).any?
  end

  def build_class_card(klass)
    pact = @classes.pact_magic_class?(klass)
    ability = klass.spellcasting_ability_override ||
      klass.catalog_class&.data&.dig("spellcasting", "spellcasting_ability", "external_key")
    {
      id: "class-#{klass.id}", kind: "class",
      name: pact ? "Pact magic" : klass.name,
      detail: pact ? "#{klass.name} #{klass.level}" : "Level #{klass.level}",
      ability: ability,
      save_dc: casting_stat(8, ability, klass.spell_save_dc_override),
      attack_bonus: casting_stat(0, ability, klass.spell_attack_bonus_override),
      preparation: class_preparation(klass, ability),
      resource_ids: @resources.resource_ids_for_class(klass),
    }
  end

  def class_preparation(klass, ability)
    levels_per_spell = LEVELS_PER_PREPARED_SPELL[@classes.srd_class_key(klass)]
    return nil unless levels_per_spell

    always, others = spells_for_class(klass).select { |spell| spell.effective_level.to_i.positive? }
      .partition { |spell| spell.roles.include?("always_prepared") }
    modifier = @abilities.modifier(ability)
    limit = [ 1, klass.level.div(levels_per_spell) + modifier ].max
    { prepared: others.count(&:prepared), limit: limit, always_prepared: always.size }
  end

  def non_class_cards
    @non_class_cards ||= spell_paths
      .select { |spell| spell.character_class.nil? && own_ability(spell) }
      .group_by { |spell| origin_key(spell) }
      .each_with_index.to_h { |(key, spells), index| [ key, build_non_class_card(spells, index) ] }
  end

  def build_non_class_card(spells, index)
    first = spells.first
    origin = first.origins.first
    kind, detail = ORIGIN_KINDS.fetch(origin&.dig("kind"), [ "manual", "Manual" ])
    # Follow the overridden ability when every path on the card shares one; otherwise keep the card's base ability.
    abilities = spells.map { |spell| own_ability(spell) }.uniq
    ability = abilities.one? ? abilities.first : (first.spellcasting_ability || abilities.first)
    {
      id: "origin-#{index + 1}", kind: kind, name: origin&.dig("source", "name") || first.name, detail: detail,
      ability: ability, save_dc: casting_stat(8, ability, nil), attack_bonus: casting_stat(0, ability, nil),
      preparation: nil, resource_ids: @resources.resource_ids_for_origin(first.origins),
    }
  end

  def path_stat(spell, ability, column, base)
    fixed = spell[column]
    override = spell["#{column}_override"]
    # The class's own override stops applying once the path has its own number or ability.
    override ||= spell.character_class&.[]("#{column}_override") unless fixed || spell.spellcasting_ability_override
    casting_stat(base, ability, override, fixed)
  end

  # @param base [Integer] - 8 for a save DC, 0 for an attack bonus.
  # @param ability [String, nil] - Casting ability, or nil when none is known.
  # @param override [Integer, nil] - The player's replacement value.
  # @param fixed [Integer, nil] - A number supplied by the access rule, used in place of the calculation.
  # @return [Hash] - DerivedValue with value, calculated and override.
  def casting_stat(base, ability, override, fixed = nil)
    modifier = ability && @abilities.modifier(ability)
    proficiency = @abilities.proficiency_bonus
    CharacterSheet.derived_value(fixed || (base + proficiency + modifier if modifier && proficiency), override)
  end

  def cast_at_level(spell)
    return spell.cast_at_level if spell.cast_at_level || spell.roles.include?("mystic_arcanum")

    slot_level = @classes.pact_magic_slot_level(spell.character_class)
    slot_level if slot_level && spell.effective_level&.between?(1, slot_level)
  end

  def uses_resource_id(spell)
    @resources.resource_ids_for_origin(spell.origins).first if uses_origin_pool?(spell)
  end

  def uses_origin_pool?(spell)
    spell.character_class.nil? && spell.effective_level.to_i.positive?
  end

  def spells_for_class(klass)
    @character.character_spells.select { |spell| spell.character_class == klass }
  end

  def own_ability(spell)
    spell.spellcasting_ability_override || spell.spellcasting_ability
  end

  def origin_key(spell)
    @resources.origin_identity(spell.origins.first) || spell.access_key
  end
end
