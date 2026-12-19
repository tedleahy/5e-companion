require "test_helper"

class SheetCastingTest < ActiveSupport::TestCase
  setup do
    @source = SrdImporter.new.call
  end

  test "class casting cards follow class order, naming and eligibility rules" do
    # Warlock renders as Pact magic with Warlock <level> and links its pact_magic resource.
    brenna = Character.new(charisma: 18)
    warlock = build_class(brenna, "warlock", 6)
    brenna.character_resources.build(id: 10, key: "pact_magic", name: "Pact magic", current: 1,
      reset_on: "short_rest", character_class: warlock)
    warlock_card = SheetCasting.new(brenna).spellcasting.first

    expected_warlock = {
      kind: "class",
      name: "Pact magic",
      detail: "Warlock 6",
      ability: "cha",
      resource_ids: [ "10" ],
    }

    assert_equal expected_warlock, warlock_card.slice(:kind, :name, :detail, :ability, :resource_ids)

    # Multiclass Wizard 5 / Rogue 2 produces only Wizard with its own level and shared slot resources.
    vesper = Character.new(intelligence: 17)
    build_class(vesper, "rogue", 2, position: 1)
    build_class(vesper, "wizard", 5, position: 0)
    vesper.character_resources.build(id: 22, key: "spell_slot_2", name: "2nd-level slots", current: 1,
      reset_on: "long_rest", state: { "slot_level" => 2 })
    vesper.character_resources.build(id: 21, key: "spell_slot_1", name: "1st-level slots", current: 2,
      reset_on: "long_rest", state: { "slot_level" => 1 })
    vesper_cards = SheetCasting.new(vesper).spellcasting

    assert_equal 1, vesper_cards.size

    expected_vesper = {
      kind: "class",
      name: "Wizard",
      detail: "Level 5",
      ability: "int",
      resource_ids: [ "21", "22" ],
    }

    assert_equal expected_vesper, vesper_cards.first.slice(:kind, :name, :detail, :ability, :resource_ids)

    # Non-casters, level-1 half-casters, and unlinked classes without overrides or spells omit cards.
    fighter = Character.new(strength: 18)
    build_class(fighter, "fighter", 8)

    assert_equal [], SheetCasting.new(fighter).spellcasting

    paladin_one = Character.new(charisma: 16)
    build_class(paladin_one, "paladin", 1)

    assert_equal [], SheetCasting.new(paladin_one).spellcasting

    paladin_two = Character.new(charisma: 16)
    build_class(paladin_two, "paladin", 2)

    assert_equal [ "Paladin" ], SheetCasting.new(paladin_two).spellcasting.map { |card| card[:name] }

    sparse = Character.new
    sparse.character_classes.build(name: "Paladin", level: 3, position: 0)

    assert_equal [], SheetCasting.new(sparse).spellcasting

    # Two eligible casting classes inserted out of position order still sort by position.
    multiclass = Character.new(intelligence: 16, wisdom: 16)
    build_class(multiclass, "cleric", 3, position: 1)
    build_class(multiclass, "wizard", 5, position: 0)

    assert_equal [ "Wizard", "Cleric" ], SheetCasting.new(multiclass).spellcasting.map { |card| card[:name] }

    # An unlinked class with an explicit override or linked spell gets a class card.
    homebrew = Character.new(intelligence: 16)
    homebrew.character_classes.build(id: 99, name: "Artificer", level: 4, position: 0,
      spellcasting_ability_override: "int")
    homebrew_card = SheetCasting.new(homebrew).spellcasting.first

    assert_equal [ "Artificer", "Level 4", "int", 13, 5 ],
      [ homebrew_card[:name], homebrew_card[:detail], homebrew_card[:ability],
        homebrew_card.dig(:save_dc, :value), homebrew_card.dig(:attack_bonus, :value), ]

    linked_char = Character.new
    linked_only = linked_char.character_classes.build(id: 100, name: "Runecaster", level: 2, position: 0)
    linked_char.character_spells.build(access_key: "rune:1", name: "Light", level: 0, character_class: linked_only)
    linked_card = SheetCasting.new(linked_char).spellcasting.first

    assert_equal [ "Runecaster", "Level 2", nil, nil, nil ],
      [ linked_card[:name], linked_card[:detail], linked_card[:ability],
        linked_card.dig(:save_dc, :value), linked_card.dig(:attack_bonus, :value), ]
  end

  test "class save DC and attack bonus derive from ability and proficiency with overrides and nil scores" do
    cases = {
      "cleric 7 wis 18" => {
        attrs: { wisdom: 18 }, class_opts: { level: 7 },
        expected: [ "wis", { value: 15, calculated: 15, override: nil }, { value: 7, calculated: 7, override: nil } ],
      },
      "ability override shifts DC and attack" => {
        attrs: { wisdom: 10, charisma: 18 }, class_opts: { level: 7, spellcasting_ability_override: "cha" },
        expected: [ "cha", { value: 15, calculated: 15, override: nil }, { value: 7, calculated: 7, override: nil } ],
      },
      "DC and attack overrides including zero keep calculated" => {
        attrs: { wisdom: 18 },
        class_opts: { level: 7, spell_save_dc_override: 18, spell_attack_bonus_override: 0 },
        expected: [ "wis", { value: 18, calculated: 15, override: 18 }, { value: 0, calculated: 7, override: 0 } ],
      },
      "missing ability leaves calculated nil and honors override" => {
        attrs: {}, class_opts: { level: 7, spell_save_dc_override: 14 },
        expected: [ "wis", { value: 14, calculated: nil, override: 14 }, { value: nil, calculated: nil, override: nil } ],
      },
    }

    expected = cases.transform_values { |entry| entry[:expected] }
    actual = cases.transform_values do |entry|
      character = Character.new(**entry[:attrs])
      build_class(character, "cleric", entry[:class_opts].fetch(:level), **entry[:class_opts].except(:level))
      card = SheetCasting.new(character).spellcasting.first
      [ card[:ability], card[:save_dc], card[:attack_bonus] ]
    end

    assert_equal expected, actual

    no_levels = Character.new(wisdom: 16)
    no_levels.character_spells.build(access_key: "race:1", name: "Guidance", level: 0, spellcasting_ability: "wis")
    card = SheetCasting.new(no_levels).spellcasting.first

    assert_equal [ nil, nil ], [ card.dig(:save_dc, :value), card.dig(:attack_bonus, :value) ]
  end

  test "preparing classes count prepared and always-prepared levelled spells and derive limits" do
    cleric_char = Character.new(wisdom: 18)
    cleric = build_class(cleric_char, "cleric", 7)
    # Cantrips never count; always_prepared never counts toward prepared even if prepared is true.
    cleric_char.character_spells.build(access_key: "c0", name: "Guidance", level: 0,
      character_class: cleric, prepared: true, roles: [ "known" ])
    cleric_char.character_spells.build(access_key: "d1", name: "Bless", level: 1,
      character_class: cleric, prepared: false, roles: [ "always_prepared" ])
    cleric_char.character_spells.build(access_key: "d2", name: "Cure wounds", level: 1,
      character_class: cleric, prepared: true, roles: [ "always_prepared" ])
    cleric_char.character_spells.build(access_key: "p1", name: "Sanctuary", level: 1,
      character_class: cleric, prepared: true, roles: [])
    cleric_char.character_spells.build(access_key: "u1", name: "Bane", level: 1,
      character_class: cleric, prepared: false, roles: [])

    expected_cleric_prep = { prepared: 1, limit: 11, always_prepared: 2 }

    assert_equal expected_cleric_prep, SheetCasting.new(cleric_char).spellcasting.first[:preparation]

    # Limit rule table across preparing and known classes.
    limit_cases = {
      "druid 4 wis 16" => [ "druid", 4, { wisdom: 16 }, 7 ],
      "wizard 5 int 17" => [ "wizard", 5, { intelligence: 17 }, 8 ],
      "cleric 1 wis 6 min 1" => [ "cleric", 1, { wisdom: 6 }, 1 ],
      "paladin 5 cha 16 half level" => [ "paladin", 5, { charisma: 16 }, 5 ],
      "paladin 2 cha 8 min 1" => [ "paladin", 2, { charisma: 8 }, 1 ],
      "cleric 7 missing wis" => [ "cleric", 7, {}, nil ],
    }
    expected_limits = limit_cases.transform_values(&:last)
    actual_limits = limit_cases.transform_values do |key, level, attrs, _|
      character = Character.new(**attrs)
      build_class(character, key, level)
      SheetCasting.new(character).spellcasting.first.dig(:preparation, :limit)
    end

    assert_equal expected_limits, actual_limits

    %w[warlock bard sorcerer ranger].each do |known_class|
      character = Character.new(charisma: 16, wisdom: 16)
      build_class(character, known_class, 3)

      assert_nil SheetCasting.new(character).spellcasting.first[:preparation]
    end
  end

  test "non-class casting cards group ability paths by origin and exclude fixed-number paths" do
    character = Character.new(charisma: 18, wisdom: 12)
    warlock = build_class(character, "warlock", 6)
    character.character_resources.build(id: 1, key: "pact_magic", name: "Pact magic", current: 1,
      reset_on: "short_rest", character_class: warlock)

    feat_source = { "content_type" => "feat", "source_key" => "11111111-1111-1111-1111-111111111111",
      "external_key" => "magic-initiate", "name" => "Magic initiate", }
    ring_source = { "content_type" => "equipment", "source_key" => @source.reference_key,
      "external_key" => "magic-items/ring-of-spell-storing", "name" => "Ring of spell storing", }
    race_source = { "content_type" => "race", "source_key" => @source.reference_key,
      "external_key" => "tiefling", "name" => "Infernal legacy", }

    character.character_resources.build(id: 2, key: "magic_initiate", name: "Magic initiate", current: 1,
      reset_on: "long_rest", maximum_override: 1,
      origins: [ { "kind" => "feat", "grant_key" => "feat:mi:res", "source" => feat_source } ])
    character.character_resources.build(id: 3, key: "ring_of_spell_storing", name: "Ring of spell storing",
      current: 3, reset_on: "manual", maximum_override: 5,
      origins: [ { "kind" => "item", "grant_key" => "item:ring:res", "source" => ring_source } ])

    guidance = character.character_spells.build(id: 11, access_key: "feat:guidance", name: "Guidance",
      level: 0, spellcasting_ability: "wis", prepared: true,
      origins: [ { "kind" => "feat", "grant_key" => "feat:guidance", "source" => feat_source } ])
    cure_feat = character.character_spells.build(id: 12, access_key: "feat:cure", name: "Cure wounds",
      level: 1, spellcasting_ability: "wis", prepared: true, cast_at_level: 1,
      origins: [ { "kind" => "feat", "grant_key" => "feat:cure", "source" => feat_source } ])
    cure_ring = character.character_spells.build(id: 13, access_key: "ring:cure", name: "Cure wounds",
      level: 1, spell_save_dc: 15, spell_attack_bonus: 7, prepared: true, cast_at_level: 2,
      origins: [ { "kind" => "item", "grant_key" => "ring:cure", "source" => ring_source } ])
    thaumaturgy = character.character_spells.build(id: 14, access_key: "race:thaumaturgy", name: "Thaumaturgy",
      level: 0, spellcasting_ability: "cha", prepared: true,
      origins: [ { "kind" => "race", "grant_key" => "race:thaumaturgy", "source" => race_source } ])

    casting = SheetCasting.new(character)
    expected_cards = [
      [ "class", "Pact magic", "Warlock 6", "cha", 15, 7, nil, [ "1" ] ],
      [ "feature", "Magic initiate", "Feat", "wis", 12, 4, nil, [ "2" ] ],
      [ "race", "Infernal legacy", "Trait", "cha", 15, 7, nil, [] ],
    ]
    actual_cards = casting.spellcasting.map do |card|
      [ card[:kind], card[:name], card[:detail], card[:ability], card.dig(:save_dc, :value),
        card.dig(:attack_bonus, :value), card[:preparation], card[:resource_ids], ]
    end

    assert_equal expected_cards, actual_cards

    feat_card_id = casting.spellcasting.second[:id]
    race_card_id = casting.spellcasting.third[:id]

    assert_equal [ feat_card_id, feat_card_id, nil, race_card_id ],
      [ guidance, cure_feat, cure_ring, thaumaturgy ].map { |spell| casting.casting_source_id(spell) }

    assert_equal [ nil, "2", "3", nil ],
      [ guidance, cure_feat, cure_ring, thaumaturgy ].map { |spell| casting.path_casting(spell)[:uses_resource_id] }

    # Overriding every path's casting ability on a non-class card updates the card's own ability and stats.
    [ guidance, cure_feat ].each { |spell| spell.spellcasting_ability_override = "cha" }
    overridden_feat_card = SheetCasting.new(character).spellcasting.second

    assert_equal [ "cha", 15, 7 ],
      [ overridden_feat_card[:ability], overridden_feat_card.dig(:save_dc, :value),
        overridden_feat_card.dig(:attack_bonus, :value), ]

    # Two distinct grant origins sharing a source_key and external_key stay isolated in cards and resource links.
    shared_source_key = "22222222-2222-2222-2222-222222222222"
    ward_feat_origin = { "kind" => "feat", "grant_key" => "feat:ward",
      "source" => { "content_type" => "feat", "source_key" => shared_source_key,
        "external_key" => "ward", "name" => "Ward feat", }, }
    ward_item_origin = { "kind" => "item", "grant_key" => "item:ward",
      "source" => { "content_type" => "equipment", "source_key" => shared_source_key,
        "external_key" => "ward", "name" => "Ward charm", }, }
    character.character_resources.build(id: 4, key: "ward_feat", name: "Ward feat", current: 1,
      reset_on: "long_rest", maximum_override: 1, origins: [ ward_feat_origin ])
    character.character_resources.build(id: 5, key: "ward_item", name: "Ward charm", current: 1,
      reset_on: "dawn", maximum_override: 1, origins: [ ward_item_origin ])
    ward_feat_spell = character.character_spells.build(id: 15, access_key: "feat:ward:shield", name: "Shield",
      level: 1, spellcasting_ability: "cha", prepared: true, origins: [ ward_feat_origin ])
    ward_item_spell = character.character_spells.build(id: 16, access_key: "item:ward:shield", name: "Shield",
      level: 1, spellcasting_ability: "cha", prepared: true, origins: [ ward_item_origin ])
    isolated = SheetCasting.new(character)
    ward_cards = isolated.spellcasting.last(2).index_by { |card| card[:name] }

    assert_equal({ "Ward feat" => [ "4" ], "Ward charm" => [ "5" ] },
      ward_cards.transform_values { |card| card[:resource_ids] })

    assert_equal [ "4", "5" ],
      [ ward_feat_spell, ward_item_spell ].map { |spell| isolated.path_casting(spell)[:uses_resource_id] }
  end

  test "per-path casting honors override, fixed value, ability override, class stats and Pact Magic cast_at_level" do
    character = Character.new(charisma: 18, intelligence: 12)
    warlock = build_class(character, "warlock", 6, spell_save_dc_override: 16)

    cantrip = character.character_spells.build(access_key: "w:eb", name: "Eldritch blast", level: 0,
      character_class: warlock)
    pact_spell = character.character_spells.build(access_key: "w:hex", name: "Hex", level: 1,
      character_class: warlock)
    ability_override_spell = character.character_spells.build(access_key: "w:int", name: "Charm person", level: 1,
      character_class: warlock, spellcasting_ability_override: "int")
    path_override_spell = character.character_spells.build(access_key: "w:ovr", name: "Fireball", level: 3,
      character_class: warlock, spell_save_dc_override: 19, spell_attack_bonus_override: 10, cast_at_level: 5)
    ring_spell = character.character_spells.build(access_key: "ring:cw", name: "Cure wounds", level: 1,
      spell_save_dc: 15, spell_attack_bonus: 7, cast_at_level: 2)
    ring_overridden = character.character_spells.build(access_key: "ring:ovr", name: "Hold person", level: 2,
      spell_save_dc: 15, spell_save_dc_override: 17, spell_attack_bonus: 7)
    custom_bare = character.character_spells.build(access_key: "custom:1", name: "Mystery", level: nil)

    casting = SheetCasting.new(character)
    expected = {
      "cantrip inherits class override, no cast_at_level" => [ "cha", 16, 7, nil ],
      "pact spell derives cast_at_level 3" => [ "cha", 16, 7, 3 ],
      "path ability override re-derives from int" => [ "int", 12, 4, 3 ],
      "path overrides win over class and keep explicit cast_at_level" => [ "cha", 19, 10, 5 ],
      "ring uses rule fixed values" => [ nil, 15, 7, 2 ],
      "ring path override wins over fixed value" => [ nil, 17, 7, nil ],
      "bare custom spell invents nothing" => [ nil, nil, nil, nil ],
    }
    paths = {
      "cantrip inherits class override, no cast_at_level" => cantrip,
      "pact spell derives cast_at_level 3" => pact_spell,
      "path ability override re-derives from int" => ability_override_spell,
      "path overrides win over class and keep explicit cast_at_level" => path_override_spell,
      "ring uses rule fixed values" => ring_spell,
      "ring path override wins over fixed value" => ring_overridden,
      "bare custom spell invents nothing" => custom_bare,
    }

    actual = paths.transform_values do |spell|
      result = casting.path_casting(spell)
      [ result[:ability], result.dig(:save_dc, :value), result.dig(:attack_bonus, :value), result[:cast_at_level] ]
    end

    assert_equal expected, actual

    assert_equal({ value: 17, calculated: 15, override: 17 }, casting.path_casting(ring_overridden)[:save_dc])

    assert_equal({ value: 19, calculated: 15, override: 19 }, casting.path_casting(path_override_spell)[:save_dc])

    # Mystic Arcanum spells on a Warlock 11+ cast at their own level, never at the Pact Magic slot level.
    high_warlock_char = Character.new(charisma: 18)
    high_warlock = build_class(high_warlock_char, "warlock", 11)
    arcanum = high_warlock_char.character_spells.build(access_key: "w:arcanum6", name: "Mass suggestion",
      level: 6, roles: [ "mystic_arcanum" ], character_class: high_warlock)
    pact_high = high_warlock_char.character_spells.build(access_key: "w:fireball", name: "Fireball",
      level: 3, roles: [ "known" ], character_class: high_warlock)
    high_casting = SheetCasting.new(high_warlock_char)

    assert_equal [ nil, 5 ],
      [ arcanum, pact_high ].map { |spell| high_casting.path_casting(spell)[:cast_at_level] }
  end

  private

  def build_class(character, key, level, position: 0, **overrides)
    catalog_class = CatalogClass.find_by!(content_source: @source, external_key: key)
    character.character_classes.build(catalog_class: catalog_class, name: catalog_class.name,
      level: level, position: position, **overrides)
  end
end
