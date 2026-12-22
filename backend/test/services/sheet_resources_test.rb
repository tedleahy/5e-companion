require "test_helper"

class SheetResourcesTest < ActiveSupport::TestCase
  setup do
    @source = SrdImporter.new.call
  end

  test "hit dice derive maximum from class level and honor overrides and missing die size" do
    character = Character.new
    wizard = build_class(character, "wizard", 5, position: 0)
    rogue = build_class(character, "rogue", 2, position: 1)
    manual = character.character_classes.build(name: "Scout", level: 4, position: 2)

    character.character_resources.build(id: 1, key: "hit_dice", name: "Wizard hit dice", current: 3,
      reset_on: "long_rest", character_class: wizard, state: { "hit_die" => 6 })
    character.character_resources.build(id: 2, key: "hit_dice", name: "Rogue hit dice", current: 2,
      reset_on: "long_rest", character_class: rogue)
    character.character_resources.build(id: 3, key: "hit_dice", name: "Scout hit dice", current: 1,
      reset_on: "short_rest", character_class: manual)
    character.character_resources.build(id: 4, key: "hit_dice", name: "Overridden hit dice", current: 0,
      reset_on: "long_rest", character_class: rogue, maximum_override: 0)

    expected = [
      [ "Wizard hit dice", "hit_dice", 5, "long_rest", nil, "d6, half recovered on a long rest" ],
      [ "Rogue hit dice", "hit_dice", 2, "long_rest", nil, "d8, half recovered on a long rest" ],
      [ "Overridden hit dice", "hit_dice", 0, "long_rest", nil, "d8, half recovered on a long rest" ],
      [ "Scout hit dice", "hit_dice", 4, "long_rest", nil, "Half recovered on a long rest" ],
    ]
    actual = SheetResources.new(CharacterSheet.new(character)).resources.map do |row|
      [ row[:name], row[:kind], row[:maximum], row[:reset_on], row[:slot_level], row[:summary] ]
    end

    assert_equal expected, actual
  end

  test "pact magic derives slot count, slot level and summary across Warlock levels" do
    expected_by_level = {
      1 => [ 1, 1, "One 1st-level slot, short rest" ],
      2 => [ 2, 1, "Two 1st-level slots, short rest" ],
      3 => [ 2, 2, "Two 2nd-level slots, short rest" ],
      5 => [ 2, 3, "Two 3rd-level slots, short rest" ],
      6 => [ 2, 3, "Two 3rd-level slots, short rest" ],
      7 => [ 2, 4, "Two 4th-level slots, short rest" ],
      9 => [ 2, 5, "Two 5th-level slots, short rest" ],
      11 => [ 3, 5, "Three 5th-level slots, short rest" ],
      17 => [ 4, 5, "Four 5th-level slots, short rest" ],
      20 => [ 4, 5, "Four 5th-level slots, short rest" ],
      21 => [ 4, 5, "Four 5th-level slots, short rest" ],
    }

    actual = expected_by_level.keys.index_with do |level|
      character = Character.new
      warlock = build_class(character, "warlock", level)
      character.character_resources.build(id: 1, key: "pact_magic", name: "Pact magic", current: 1,
        reset_on: "short_rest", character_class: warlock)
      row = SheetResources.new(CharacterSheet.new(character)).resources.first
      [ row[:maximum], row[:slot_level], row[:summary] ]
    end

    assert_equal expected_by_level, actual

    overridden = Character.new
    warlock = build_class(overridden, "warlock", 6)
    overridden.character_resources.build(id: 1, key: "pact_magic", name: "Pact magic", current: 1,
      reset_on: "short_rest", character_class: warlock, maximum_override: 3)
    row = SheetResources.new(CharacterSheet.new(overridden)).resources.first

    assert_equal [ 3, 3, "Three 3rd-level slots, short rest" ], [ row[:maximum], row[:slot_level], row[:summary] ]
  end

  test "spell slots derive from a single casting class or the multiclass caster table" do
    cases = {
      "cleric 7" => [ [ [ "cleric", 7 ] ], [ 4, 3, 3, 1, 0, 0, 0, 0, 0 ] ],
      "wizard 17" => [ [ [ "wizard", 17 ] ], [ 4, 3, 3, 3, 2, 1, 1, 1, 1 ] ],
      "cleric 20" => [ [ [ "cleric", 20 ] ], [ 4, 3, 3, 3, 3, 2, 2, 1, 1 ] ],
      "wizard 5 / rogue 2" => [ [ [ "wizard", 5 ], [ "rogue", 2 ] ], [ 4, 3, 2, 0, 0, 0, 0, 0, 0 ] ],
      "paladin 1" => [ [ [ "paladin", 1 ] ], [ 0, 0, 0, 0, 0, 0, 0, 0, 0 ] ],
      "paladin 2" => [ [ [ "paladin", 2 ] ], [ 2, 0, 0, 0, 0, 0, 0, 0, 0 ] ],
      "paladin 3" => [ [ [ "paladin", 3 ] ], [ 3, 0, 0, 0, 0, 0, 0, 0, 0 ] ],
      "paladin 3 / ranger 1" => [ [ [ "paladin", 3 ], [ "ranger", 1 ] ], [ 3, 0, 0, 0, 0, 0, 0, 0, 0 ] ],
      "paladin 5" => [ [ [ "paladin", 5 ] ], [ 4, 2, 0, 0, 0, 0, 0, 0, 0 ] ],
      "cleric 3 / paladin 3" => [ [ [ "cleric", 3 ], [ "paladin", 3 ] ], [ 4, 3, 0, 0, 0, 0, 0, 0, 0 ] ],
      "wizard 5 / cleric 2" => [ [ [ "wizard", 5 ], [ "cleric", 2 ] ], [ 4, 3, 3, 1, 0, 0, 0, 0, 0 ] ],
      "cleric 5 / warlock 3" => [ [ [ "cleric", 5 ], [ "warlock", 3 ] ], [ 4, 3, 2, 0, 0, 0, 0, 0, 0 ] ],
      "wizard 10 / cleric 9" => [ [ [ "wizard", 10 ], [ "cleric", 9 ] ], [ 4, 3, 3, 3, 3, 2, 1, 1, 1 ] ],
      "wizard 12 / cleric 10" => [ [ [ "wizard", 12 ], [ "cleric", 10 ] ], [ 4, 3, 3, 3, 3, 2, 2, 1, 1 ] ],
    }

    expected = cases.transform_values(&:last)
    actual = cases.transform_values do |classes, _|
      character = Character.new
      classes.each_with_index { |(key, level), index| build_class(character, key, level, position: index) }
      (1..9).each do |slot_level|
        character.character_resources.build(id: slot_level, key: "spell_slot_#{slot_level}",
          name: "#{slot_level} slots", current: 0, reset_on: "long_rest", state: { "slot_level" => slot_level })
      end
      SheetResources.new(CharacterSheet.new(character)).resources.map { |row| row[:maximum] }
    end

    assert_equal expected, actual

    character = Character.new
    build_class(character, "cleric", 7)
    character.character_resources.build(id: 1, key: "spell_slot_1", name: "1st-level slots", current: 3,
      reset_on: "long_rest", maximum_override: 6, state: { "slot_level" => 1 })
    row = SheetResources.new(CharacterSheet.new(character)).resources.first

    assert_equal({ kind: "spell_slots", maximum: 6, slot_level: 1, summary: nil },
      row.slice(:kind, :maximum, :slot_level, :summary))
  end

  test "class feature resources derive maximums and summaries across SRD bands" do
    expected = {
      [ "cleric", 1, "channel_divinity", "short_rest" ] => [ 0, nil ],
      [ "cleric", 2, "channel_divinity", "short_rest" ] => [ 1, "One use, short rest" ],
      [ "cleric", 6, "channel_divinity", "short_rest" ] => [ 2, "Two uses, short rest" ],
      [ "cleric", 18, "channel_divinity", "short_rest" ] => [ 3, "Three uses, short rest" ],
      [ "paladin", 2, "channel_divinity", "short_rest" ] => [ 0, nil ],
      [ "paladin", 3, "channel_divinity", "short_rest" ] => [ 1, "One use, short rest" ],
      [ "fighter", 1, "action_surge", "short_rest" ] => [ 0, nil ],
      [ "fighter", 8, "action_surge", "short_rest" ] => [ 1, "One extra action, short rest" ],
      [ "fighter", 17, "action_surge", "short_rest" ] => [ 2, "Two extra actions, short rest" ],
      [ "fighter", 8, "second_wind", "short_rest" ] => [ 1, "Heal 1d10+8, short rest" ],
      [ "warlock", 6, "dark_ones_own_luck", "short_rest" ] => [ 1, "Add 1d10, short rest" ],
      [ "wizard", 1, "arcane_recovery", "long_rest" ] => [ 1, "Up to one slot level after a short rest, once per long rest" ],
      [ "wizard", 5, "arcane_recovery", "long_rest" ] => [ 1, "Up to three slot levels after a short rest, once per long rest" ],
      [ "paladin", 3, "lay_on_hands", "long_rest" ] => [ 15, nil ],
      [ "fighter", 13, "indomitable", "long_rest" ] => [ 2, nil ],
      [ "monk", 6, "ki", "short_rest" ] => [ 6, nil ],
      [ "barbarian", 6, "rage", "long_rest" ] => [ 4, nil ],
      [ "barbarian", 19, "rage", "long_rest" ] => [ 6, nil ],
      # Unlimited at level 20.
      [ "barbarian", 20, "rage", "long_rest" ] => [ nil, nil ],
      [ "sorcerer", 6, "sorcery_points", "long_rest" ] => [ 6, nil ],
      [ "druid", 1, "wild_shape", "short_rest" ] => [ 0, nil ],
      [ "druid", 2, "wild_shape", "short_rest" ] => [ 2, nil ],
      # Scales with the Charisma score in the last column.
      [ "bard", 5, "bardic_inspiration", "short_rest", 16 ] => [ 3, nil ],
      [ "bard", 5, "bardic_inspiration", "short_rest", 8 ] => [ 1, nil ],
      [ "warlock", 10, "mystic_arcanum_6", "long_rest" ] => [ 0, nil ],
      [ "warlock", 11, "mystic_arcanum_6", "long_rest" ] => [ 1, nil ],
      [ "warlock", 12, "mystic_arcanum_7", "long_rest" ] => [ 0, nil ],
      [ "warlock", 13, "mystic_arcanum_7", "long_rest" ] => [ 1, nil ],
      [ "warlock", 14, "mystic_arcanum_8", "long_rest" ] => [ 0, nil ],
      [ "warlock", 15, "mystic_arcanum_8", "long_rest" ] => [ 1, nil ],
      [ "warlock", 16, "mystic_arcanum_9", "long_rest" ] => [ 0, nil ],
      [ "warlock", 17, "mystic_arcanum_9", "long_rest" ] => [ 1, nil ],
    }

    actual = expected.keys.index_with do |class_key, level, key, reset_on, charisma|
      character = Character.new(charisma: charisma)
      klass = build_class(character, class_key, level)
      character.character_resources.build(id: 1, key: key, name: key.humanize, current: 0,
        reset_on: reset_on, character_class: klass)
      row = SheetResources.new(CharacterSheet.new(character)).resources.first
      [ row[:maximum], row[:summary] ]
    end

    assert_equal expected, actual

    unknown = Character.new
    unknown.character_resources.build(id: 1, key: "custom_pool", name: "Custom pool", current: 0, reset_on: "long_rest")
    row = SheetResources.new(CharacterSheet.new(unknown)).resources.first

    assert_equal [ nil, nil ], [ row[:maximum], row[:summary] ]
  end

  test "resources sort by plan order and build feat, item and manual feature summaries" do
    character = Character.new
    wizard = build_class(character, "wizard", 5, position: 0)
    rogue = build_class(character, "rogue", 2, position: 1)

    character.character_features.build(name: "Portent", position: 3,
      description: "Swap a roll for a foretold d20, long rest")
    character.character_features.build(name: "Preserve life", position: 4,
      feature: Feature.find_by!(content_source: @source, external_key: "channel-divinity-preserve-life"))
    character.character_features.build(name: "Channel divinity", position: 0,
      feature: Feature.find_by!(content_source: @source, external_key: "channel-divinity-2-rest"))
    character.character_features.build(name: "Arcane recovery", position: 1)

    feat_source = { "content_type" => "feat", "source_key" => "11111111-1111-1111-1111-111111111111",
      "external_key" => "magic-initiate", "name" => "Magic initiate", }
    ring_source = { "content_type" => "equipment", "source_key" => @source.reference_key,
      "external_key" => "magic-items/ring-of-spell-storing", "name" => "Ring of spell storing", }
    homebrew_ring_source = { "content_type" => "equipment", "source_key" => "11111111-1111-1111-1111-111111111111",
      "external_key" => "magic-items/ring-of-spell-storing", "name" => "Homebrew ring", }

    character.character_spells.build(access_key: "feat:cure-wounds", name: "Cure wounds", level: 1,
      spellcasting_ability: "wis", prepared: true, cast_at_level: 1,
      origins: [ { "kind" => "feat", "grant_key" => "feat:cure-wounds", "source" => feat_source } ])
    character.character_spells.build(access_key: "ring:cure-wounds", name: "Cure wounds", level: 1,
      spell_save_dc: 15, spell_attack_bonus: 7, prepared: true, cast_at_level: 2,
      origins: [ { "kind" => "item", "grant_key" => "ring:cure-wounds", "source" => ring_source } ])

    # Add resources intentionally out of display order.
    character.character_resources.build(id: 50, key: "ring_of_spell_storing", name: "Ring of spell storing",
      current: 3, reset_on: "manual", maximum_override: 5,
      origins: [ { "kind" => "item", "grant_key" => "item:ring:res", "source" => ring_source } ])
    character.character_resources.build(id: 55, key: "homebrew_ring", name: "Homebrew ring",
      current: 2, reset_on: "dawn", maximum_override: 3,
      origins: [ { "kind" => "item", "grant_key" => "item:hb-ring:res", "source" => homebrew_ring_source } ])
    character.character_resources.build(id: 40, key: "magic_initiate", name: "Magic initiate",
      current: 1, reset_on: "long_rest", maximum_override: 1,
      origins: [ { "kind" => "feat", "grant_key" => "feat:mi:res", "source" => feat_source } ])
    character.character_resources.build(id: 60, key: "lucky_coin", name: "Lucky coin",
      current: 1, reset_on: "manual", maximum_override: 1)
    character.character_resources.build(id: 32, key: "hit_dice", name: "Rogue hit dice",
      current: 2, reset_on: "long_rest", character_class: rogue, state: { "hit_die" => 8 })
    character.character_resources.build(id: 31, key: "hit_dice", name: "Wizard hit dice",
      current: 3, reset_on: "long_rest", character_class: wizard, state: { "hit_die" => 6 })
    character.character_resources.build(id: 22, key: "portent", name: "Portent",
      current: 1, reset_on: "long_rest", maximum_override: 2, character_class: wizard)
    character.character_resources.build(id: 23, key: "channel_divinity", name: "Channel divinity",
      current: 1, reset_on: "short_rest", maximum_override: 2, character_class: wizard)
    character.character_resources.build(id: 21, key: "arcane_recovery", name: "Arcane recovery",
      current: 1, reset_on: "long_rest", character_class: wizard)
    character.character_resources.build(id: 12, key: "spell_slot_2", name: "2nd-level slots",
      current: 1, reset_on: "long_rest", state: { "slot_level" => 2 })
    character.character_resources.build(id: 11, key: "spell_slot_1", name: "1st-level slots",
      current: 2, reset_on: "long_rest", state: { "slot_level" => 1 })

    expected = [
      [ "11", "1st-level slots", nil ],
      [ "12", "2nd-level slots", nil ],
      [ "23", "Channel divinity", "Two uses, short rest" ],
      [ "21", "Arcane recovery", "Up to three slot levels after a short rest, once per long rest" ],
      [ "22", "Portent", "Swap a roll for a foretold d20, long rest" ],
      [ "31", "Wizard hit dice", "d6, half recovered on a long rest" ],
      [ "32", "Rogue hit dice", "d8, half recovered on a long rest" ],
      [ "40", "Magic initiate", "Cure wounds once, long rest" ],
      [ "50", "Ring of spell storing", "Stored levels, refilled by hand" ],
      [ "55", "Homebrew ring", nil ],
      [ "60", "Lucky coin", nil ],
    ]
    actual = SheetResources.new(CharacterSheet.new(character)).resources.map { |row| [ row[:id], row[:name], row[:summary] ] }

    assert_equal expected, actual
  end

  test "unlimited is true only for a level 20 barbarian's own Rage count" do
    expected = {
      [ "barbarian", 19, "rage", nil ] => [ 6, false ],
      [ "barbarian", 20, "rage", nil ] => [ nil, true ],
      # The player's own number wins.
      [ "barbarian", 20, "rage", 8 ] => [ 8, false ],
      # An unknown maximum isn't an unlimited one.
      [ "barbarian", 20, "custom_pool", nil ] => [ nil, false ],
      # Levels have no upper limit, so a real count can equal the SRD's number for unlimited.
      [ "rogue", 9999, "hit_dice", nil ] => [ 9999, false ],
    }

    actual = expected.keys.index_with do |class_key, level, key, override|
      character = Character.new
      klass = build_class(character, class_key, level)
      character.character_resources.build(id: 1, key: key, name: key.humanize, current: 2,
        reset_on: "long_rest", character_class: klass, maximum_override: override)
      SheetResources.new(CharacterSheet.new(character)).resources.first.values_at(:maximum, :unlimited)
    end

    assert_equal expected, actual
  end

  test "class resources follow the SRD feature whose key they start" do
    cases = {
      "druid" => [ 2, "wild_shape", "Wild shape", "wild-shape-cr-1-4-or-below-no-flying-or-swim-speed" ],
      "bard" => [ 1, "bardic_inspiration", "Bardic inspiration", "bardic-inspiration-d6" ],
      "fighter" => [ 9, "indomitable", "Indomitable", "indomitable-1-use" ],
    }

    expected = cases.transform_values { |_, _, name, _| [ name, "Zeal" ] }
    actual = cases.to_h do |class_key, (level, key, name, feature_key)|
      character = Character.new(charisma: 14)
      klass = build_class(character, class_key, level)
      feature = Feature.find_by!(content_source: @source, external_key: feature_key)
      character.character_features.build(feature: feature, name: feature.name, position: 0)
      character.character_features.build(name: "Zeal", position: 1)
      character.character_resources.build(id: 1, key: "zeal", name: "Zeal", current: 1,
        reset_on: "long_rest", character_class: klass)
      character.character_resources.build(id: 2, key: key, name: name, current: 1,
        reset_on: "long_rest", character_class: klass)
      [ class_key, SheetResources.new(CharacterSheet.new(character)).resources.map { |row| row[:name] } ]
    end

    assert_equal expected, actual
  end

  test "a class resource ignores an earlier SRD feature whose key only starts the same" do
    cases = {
      "monk" => [ 6, "ki", "Ki", %w[ki-empowered-strikes ki] ],
      "fighter" => [ 9, "indomitable", "Indomitable", %w[indomitable-might indomitable-1-use] ],
    }

    expected = cases.transform_values { |_, _, name, _| [ "Zeal", name ] }
    actual = cases.to_h do |class_key, (level, key, name, (unrelated_key, feature_key))|
      character = Character.new
      klass = build_class(character, class_key, level)
      unrelated, feature = [ unrelated_key, feature_key ].map do |external_key|
        Feature.find_by!(content_source: @source, external_key: external_key)
      end
      character.character_features.build(feature: unrelated, name: unrelated.name, position: 0)
      character.character_features.build(name: "Zeal", position: 1)
      character.character_features.build(feature: feature, name: feature.name, position: 2)
      character.character_resources.build(id: 1, key: key, name: name, current: 1,
        reset_on: "long_rest", character_class: klass)
      character.character_resources.build(id: 2, key: "zeal", name: "Zeal", current: 1,
        reset_on: "long_rest", character_class: klass)
      [ class_key, SheetResources.new(CharacterSheet.new(character)).resources.map { |row| row[:name] } ]
    end

    assert_equal expected, actual
  end

  test "a class resource ignores an earlier manual feature with the same name" do
    character = Character.new
    wizard = build_class(character, "wizard", 5)
    subclass_source = { "content_type" => "subclass", "source_key" => "11111111-1111-1111-1111-111111111111",
      "external_key" => "divination", "name" => "Divination", }
    character.character_features.build(name: "Portent", position: 0, description: "A weather omen",
      origins: [ { "kind" => "manual", "grant_key" => "manual:portent" } ])
    character.character_features.build(name: "Arcane recovery", position: 1)
    character.character_features.build(name: "Portent", position: 2, description: "Swap a roll for a foretold d20",
      origins: [ { "kind" => "subclass", "grant_key" => "subclass:portent", "source" => subclass_source } ])
    character.character_resources.build(id: 1, key: "portent", name: "Portent", current: 1,
      reset_on: "long_rest", maximum_override: 2, character_class: wizard)
    character.character_resources.build(id: 2, key: "arcane_recovery", name: "Arcane recovery", current: 1,
      reset_on: "long_rest", character_class: wizard)

    expected = [
      [ "Arcane recovery", "Up to three slot levels after a short rest, once per long rest" ],
      [ "Portent", "Swap a roll for a foretold d20" ],
    ]

    assert_equal expected, SheetResources.new(CharacterSheet.new(character)).resources.map { |row| [ row[:name], row[:summary] ] }
  end

  test "a catalog resource line ends with the saved recovery timing" do
    ring_source = { "content_type" => "equipment", "source_key" => @source.reference_key,
      "external_key" => "magic-items/ring-of-spell-storing", "name" => "Ring of spell storing", }
    expected = { "manual" => "Stored levels, refilled by hand", "dawn" => "Stored levels, at dawn" }

    actual = expected.keys.index_with do |reset_on|
      character = Character.new
      character.character_resources.build(id: 1, key: "ring_of_spell_storing", name: "Ring of spell storing",
        current: 3, reset_on: reset_on, maximum_override: 5,
        origins: [ { "kind" => "item", "grant_key" => "item:ring:res", "source" => ring_source } ])
      SheetResources.new(CharacterSheet.new(character)).resources.first[:summary]
    end

    assert_equal expected, actual
  end

  private

  def build_class(character, key, level, position: 0)
    catalog_class = CatalogClass.find_by!(content_source: @source, external_key: key)
    character.character_classes.build(catalog_class: catalog_class, name: catalog_class.name,
      level: level, position: position)
  end
end
