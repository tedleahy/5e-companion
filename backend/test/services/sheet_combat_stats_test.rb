require "test_helper"

class SheetCombatStatsTest < ActiveSupport::TestCase
  setup do
    @source = SrdImporter.new.call
    @homebrew = User.create!(email: "combat-stats@example.test", password: "a-password").homebrew_source
    @homebrew_class = CatalogClass.create!(
      content_source: @homebrew,
      external_key: "wanderer",
      name: "Wanderer",
      hit_die: 8,
    )
  end

  test "armor class calculates equipped light, medium, heavy armor and at most one shield" do
    leather = srd_equipment("equipment/leather-armor")
    scale = srd_equipment("equipment/scale-mail")
    chain = srd_equipment("equipment/chain-mail")
    shield = srd_equipment("equipment/shield")
    zero_cap = Equipment.create!(
      content_source: @homebrew,
      external_key: "equipment/rigid-vest",
      name: "Rigid vest",
      data: { "armor_category" => "Medium", "armor_class" => { "base" => 13, "dex_bonus" => true, "max_bonus" => 0 } },
    )

    cases = {
      light_with_dex: { dex: 16, items: [ { equipment: leather, equipped: true } ] },
      light_missing_dex: { dex: nil, items: [ { equipment: leather, equipped: true } ] },
      medium_capped_dex: { dex: 18, items: [ { equipment: scale, equipped: true } ] },
      medium_negative_dex: { dex: 8, items: [ { equipment: scale, equipped: true } ] },
      medium_missing_dex: { dex: nil, items: [ { equipment: scale, equipped: true } ] },
      zero_cap_positive_dex: { dex: 16, items: [ { equipment: zero_cap, equipped: true } ] },
      zero_cap_negative_dex: { dex: 8, items: [ { equipment: zero_cap, equipped: true } ] },
      heavy_ignores_positive_dex: { dex: 18, items: [ { equipment: chain, equipped: true } ] },
      heavy_ignores_negative_dex: { dex: 8, items: [ { equipment: chain, equipped: true } ] },
      heavy_missing_dex: { dex: nil, items: [ { equipment: chain, equipped: true } ] },
      heavy_and_shield: { dex: 10, items: [ { equipment: chain, equipped: true }, { equipment: shield, equipped: true } ] },
      unarmored_and_shield: { dex: 14, items: [ { equipment: shield, equipped: true } ] },
      shield_without_base: { dex: nil, items: [ { equipment: shield, equipped: true } ] },
      two_shields_count_once: {
        dex: 14,
        items: [ { equipment: shield, equipped: true }, { equipment: shield, equipped: true } ],
      },
      unequipped_ignored: {
        dex: 14,
        items: [ { equipment: chain, equipped: false }, { equipment: shield, equipped: false } ],
      },
      manual_item_ignored: { dex: 14, items: [ { name: "Cloak", equipped: true } ] },
      two_armors_take_highest: {
        dex: 14,
        items: [ { equipment: leather, equipped: true }, { equipment: chain, equipped: true } ],
      },
      two_armors_reversed: {
        dex: 14,
        items: [ { equipment: chain, equipped: true }, { equipment: leather, equipped: true } ],
      },
    }

    expected_ac = {
      light_with_dex: 14,
      light_missing_dex: nil,
      medium_capped_dex: 16,
      medium_negative_dex: 13,
      medium_missing_dex: nil,
      zero_cap_positive_dex: 13,
      zero_cap_negative_dex: 12,
      heavy_ignores_positive_dex: 16,
      heavy_ignores_negative_dex: 16,
      heavy_missing_dex: 16,
      heavy_and_shield: 18,
      unarmored_and_shield: 14,
      shield_without_base: nil,
      two_shields_count_once: 14,
      unequipped_ignored: 12,
      manual_item_ignored: 12,
      two_armors_take_highest: 16,
      two_armors_reversed: 16,
    }

    actual_ac = cases.transform_values do |spec|
      character = build_character(dexterity: spec[:dex], items: spec[:items])
      SheetCombatStats.new(character).armor_class[:calculated]
    end

    assert_equal expected_ac, actual_ac

    contained = build_character(dexterity: 14)
    pack = contained.character_items.build(name: "Backpack", equipment: srd_equipment("equipment/backpack"))
    contained.character_items.build(name: "Chain mail", equipment: chain, equipped: true, container_item: pack)
    contained.character_items.build(name: "Shield", equipment: shield, equipped: true, container_item: pack)

    assert_equal 12, SheetCombatStats.new(contained).armor_class[:calculated]
  end

  test "armor class applies SRD unarmored formulas and Defense fighting style" do
    leather = srd_equipment("equipment/leather-armor")
    shield = srd_equipment("equipment/shield")
    acless_heavy = Equipment.create!(
      content_source: @homebrew,
      external_key: "equipment/unfinished-plate",
      name: "Unfinished plate",
      data: { "armor_category" => "Heavy", "str_minimum" => 13 },
    )
    acless_shield = Equipment.create!(
      content_source: @homebrew,
      external_key: "equipment/unfinished-shield",
      name: "Unfinished shield",
      data: { "armor_category" => "Shield" },
    )
    homebrew_draconic = homebrew_feature("draconic-resilience", "Draconic resilience", 1)
    homebrew_defense = homebrew_feature("fighter-fighting-style-defense", "Fighting style: Defense", 1)

    cases = {
      unarmored_base: { dex: 14 },
      unarmored_missing_dex: { dex: nil },
      barbarian_unarmored: { dex: 14, con: 16, features: [ "barbarian-unarmored-defense" ] },
      barbarian_with_shield: {
        dex: 14,
        con: 16,
        features: [ "barbarian-unarmored-defense" ],
        items: [ { equipment: shield, equipped: true } ],
      },
      barbarian_missing_con_falls_back: { dex: 14, con: nil, features: [ "barbarian-unarmored-defense" ] },
      barbarian_negative_con_keeps_base: { dex: 14, con: 8, features: [ "barbarian-unarmored-defense" ] },
      monk_unarmored: { dex: 16, wis: 16, features: [ "monk-unarmored-defense" ] },
      monk_missing_wis_falls_back: { dex: 16, wis: nil, features: [ "monk-unarmored-defense" ] },
      monk_with_shield_disables_unarmored: {
        dex: 16,
        wis: 18,
        features: [ "monk-unarmored-defense" ],
        items: [ { equipment: shield, equipped: true } ],
      },
      monk_with_acless_shield_disables_unarmored: {
        dex: 16,
        wis: 18,
        features: [ "monk-unarmored-defense" ],
        items: [ { equipment: acless_shield, equipped: true } ],
      },
      draconic_unarmored: { dex: 14, features: [ "draconic-resilience" ] },
      draconic_with_shield: {
        dex: 14,
        features: [ "draconic-resilience" ],
        items: [ { equipment: shield, equipped: true } ],
      },
      multiclass_picks_highest_no_shield: {
        dex: 14,
        con: 14,
        wis: 18,
        features: [ "barbarian-unarmored-defense", "monk-unarmored-defense", "draconic-resilience" ],
      },
      multiclass_picks_highest_with_shield: {
        dex: 14,
        con: 14,
        wis: 18,
        features: [ "barbarian-unarmored-defense", "monk-unarmored-defense", "draconic-resilience" ],
        items: [ { equipment: shield, equipped: true } ],
      },
      armor_disables_unarmored_formulas: {
        dex: 14,
        con: 18,
        wis: 18,
        features: [ "barbarian-unarmored-defense", "monk-unarmored-defense", "draconic-resilience" ],
        items: [ { equipment: leather, equipped: true } ],
      },
      acless_armor_disables_unarmored_formulas: {
        dex: 14,
        wis: 18,
        features: [ "monk-unarmored-defense", "draconic-resilience" ],
        items: [ { equipment: acless_heavy, equipped: true } ],
      },
      fighter_defense_with_armor: {
        dex: 14,
        features: [ "fighter-fighting-style-defense" ],
        items: [ { equipment: leather, equipped: true } ],
      },
      paladin_defense_with_armor: {
        dex: 14,
        features: [ "fighting-style-defense" ],
        items: [ { equipment: leather, equipped: true } ],
      },
      ranger_defense_with_armor: {
        dex: 14,
        features: [ "ranger-fighting-style-defense" ],
        items: [ { equipment: leather, equipped: true } ],
      },
      defense_does_not_stack: {
        dex: 14,
        features: [ "fighter-fighting-style-defense", "fighting-style-defense" ],
        items: [ { equipment: leather, equipped: true } ],
      },
      defense_requires_armor_not_shield: {
        dex: 14,
        features: [ "fighter-fighting-style-defense" ],
        items: [ { equipment: shield, equipped: true } ],
      },
      homebrew_features_ignored: {
        dex: 14,
        raw_features: [ homebrew_draconic, homebrew_defense ],
        items: [ { equipment: leather, equipped: true } ],
      },
      homebrew_unarmored_ignored: {
        dex: 14,
        raw_features: [ homebrew_draconic ],
      },
    }

    expected_ac = {
      unarmored_base: 12,
      unarmored_missing_dex: nil,
      barbarian_unarmored: 15,
      barbarian_with_shield: 17,
      barbarian_missing_con_falls_back: 12,
      barbarian_negative_con_keeps_base: 12,
      monk_unarmored: 16,
      monk_missing_wis_falls_back: 13,
      monk_with_shield_disables_unarmored: 15,
      monk_with_acless_shield_disables_unarmored: 13,
      draconic_unarmored: 15,
      draconic_with_shield: 17,
      multiclass_picks_highest_no_shield: 16,
      multiclass_picks_highest_with_shield: 17,
      armor_disables_unarmored_formulas: 13,
      acless_armor_disables_unarmored_formulas: nil,
      fighter_defense_with_armor: 14,
      paladin_defense_with_armor: 14,
      ranger_defense_with_armor: 14,
      defense_does_not_stack: 14,
      defense_requires_armor_not_shield: 14,
      homebrew_features_ignored: 13,
      homebrew_unarmored_ignored: 12,
    }

    actual_ac = cases.transform_values do |spec|
      character = build_character(
        dexterity: spec[:dex],
        constitution: spec[:con],
        wisdom: spec[:wis],
        features: spec.fetch(:features, []),
        raw_features: spec.fetch(:raw_features, []),
        items: spec.fetch(:items, []),
      )
      SheetCombatStats.new(character).armor_class[:calculated]
    end

    assert_equal expected_ac, actual_ac
  end

  test "armor class preserves calculated and override values including zero and nil calculated" do
    chain = srd_equipment("equipment/chain-mail")
    shield = srd_equipment("equipment/shield")

    alarra = build_character(
      dexterity: 10,
      overrides: { "armor_class" => 19 },
      items: [ { equipment: chain, equipped: true }, { equipment: shield, equipped: true } ],
    )
    zero_override = build_character(dexterity: 14, overrides: { "armor_class" => 0 })
    kethra = build_character(dexterity: nil, overrides: { "armor_class" => 18 })
    derived = build_character(dexterity: 14)

    assert_equal({ value: 19, calculated: 18, override: 19 }, SheetCombatStats.new(alarra).armor_class)

    assert_equal({ value: 0, calculated: 12, override: 0 }, SheetCombatStats.new(zero_override).armor_class)

    assert_equal({ value: 18, calculated: nil, override: 18 }, SheetCombatStats.new(kethra).armor_class)

    assert_equal({ value: 12, calculated: 12, override: nil }, SheetCombatStats.new(derived).armor_class)
  end

  test "initiative uses Dexterity and half-proficiency features without an override" do
    homebrew_athlete = homebrew_feature("remarkable-athlete", "Remarkable athlete", 7)

    cases = {
      positive_dex: { dex: 14, level: 6 },
      zero_dex: { dex: 10, level: 7 },
      negative_dex: { dex: 8, level: 1 },
      level_zero_with_dex: { dex: 14, level: 0 },
      missing_dex: { dex: nil, level: 3 },
      remarkable_athlete_odd_prof: { dex: 12, level: 8, features: [ "remarkable-athlete" ] },
      remarkable_athlete_prof_5: { dex: 12, level: 13, features: [ "remarkable-athlete" ] },
      jack_of_all_trades_odd_prof: { dex: 12, level: 8, features: [ "jack-of-all-trades" ] },
      jack_of_all_trades_even_prof: { dex: 12, level: 9, features: [ "jack-of-all-trades" ] },
      both_features_do_not_stack: { dex: 12, level: 8, features: [ "remarkable-athlete", "jack-of-all-trades" ] },
      half_feature_missing_dex: { dex: nil, level: 8, features: [ "remarkable-athlete" ] },
      half_feature_missing_level: { dex: 12, level: 0, features: [ "remarkable-athlete" ] },
      homebrew_athlete_ignored: { dex: 12, level: 8, raw_features: [ homebrew_athlete ] },
    }

    expected_initiative = {
      positive_dex: { value: 2, calculated: 2, override: nil },
      zero_dex: { value: 0, calculated: 0, override: nil },
      negative_dex: { value: -1, calculated: -1, override: nil },
      level_zero_with_dex: { value: 2, calculated: 2, override: nil },
      missing_dex: { value: nil, calculated: nil, override: nil },
      remarkable_athlete_odd_prof: { value: 3, calculated: 3, override: nil },
      remarkable_athlete_prof_5: { value: 4, calculated: 4, override: nil },
      jack_of_all_trades_odd_prof: { value: 2, calculated: 2, override: nil },
      jack_of_all_trades_even_prof: { value: 3, calculated: 3, override: nil },
      both_features_do_not_stack: { value: 3, calculated: 3, override: nil },
      half_feature_missing_dex: { value: nil, calculated: nil, override: nil },
      half_feature_missing_level: { value: nil, calculated: nil, override: nil },
      homebrew_athlete_ignored: { value: 1, calculated: 1, override: nil },
    }

    actual_initiative = cases.transform_values do |spec|
      character = build_character(
        dexterity: spec[:dex],
        level: spec[:level],
        features: spec.fetch(:features, []),
        raw_features: spec.fetch(:raw_features, []),
      )
      SheetCombatStats.new(character).initiative
    end

    assert_equal expected_initiative, actual_initiative
  end

  test "speed derives from linked race and heavy armor Strength minimum with Dwarf exception" do
    human = srd_race("human")
    dwarf = srd_race("dwarf")
    gnome = srd_race("gnome")
    slow_race = Race.create!(
      content_source: @homebrew,
      external_key: "slugfolk",
      name: "Slugfolk",
      walking_speed: 5,
      size: "small",
    )
    homebrew_dwarf = Race.create!(
      content_source: @homebrew,
      external_key: "dwarf",
      name: "Dwarf",
      walking_speed: 25,
      size: "medium",
    )
    chain = srd_equipment("equipment/chain-mail")
    plate = srd_equipment("equipment/plate-armor")
    medium_with_str = Equipment.create!(
      content_source: @homebrew,
      external_key: "equipment/bulky-hauberk",
      name: "Bulky hauberk",
      data: {
        "armor_category" => "Medium",
        "armor_class" => { "base" => 14, "dex_bonus" => true, "max_bonus" => 2 },
        "str_minimum" => 13,
      },
    )

    cases = {
      human_base: { race: human, str: 10 },
      gnome_base: { race: gnome, str: 8 },
      unlinked_race_only_name: { race: nil, race_name: "Dwarf", str: 16 },
      human_meets_chain_minimum: { race: human, str: 13, items: [ { equipment: chain, equipped: true } ] },
      human_below_chain_minimum: { race: human, str: 12, items: [ { equipment: chain, equipped: true } ] },
      human_below_plate_minimum: { race: human, str: 14, items: [ { equipment: plate, equipped: true } ] },
      human_below_medium_minimum: { race: human, str: 12, items: [ { equipment: medium_with_str, equipped: true } ] },
      srd_dwarf_below_medium_minimum: { race: dwarf, str: 12, items: [ { equipment: medium_with_str, equipped: true } ] },
      penalty_clamps_at_zero: { race: slow_race, str: 8, items: [ { equipment: chain, equipped: true } ] },
      unequipped_heavy_no_penalty: { race: human, str: 8, items: [ { equipment: chain, equipped: false } ] },
      srd_dwarf_ignores_heavy_penalty: { race: dwarf, str: 8, items: [ { equipment: plate, equipped: true } ] },
      srd_dwarf_missing_str_keeps_speed: { race: dwarf, str: nil, items: [ { equipment: chain, equipped: true } ] },
      homebrew_dwarf_takes_penalty: { race: homebrew_dwarf, str: 8, items: [ { equipment: chain, equipped: true } ] },
      human_missing_str_in_heavy_is_nil: { race: human, str: nil, items: [ { equipment: chain, equipped: true } ] },
    }

    expected_speeds = {
      human_base: 30,
      gnome_base: 25,
      unlinked_race_only_name: nil,
      human_meets_chain_minimum: 30,
      human_below_chain_minimum: 20,
      human_below_plate_minimum: 20,
      human_below_medium_minimum: 20,
      srd_dwarf_below_medium_minimum: 15,
      penalty_clamps_at_zero: 0,
      unequipped_heavy_no_penalty: 30,
      srd_dwarf_ignores_heavy_penalty: 25,
      srd_dwarf_missing_str_keeps_speed: 25,
      homebrew_dwarf_takes_penalty: 15,
      human_missing_str_in_heavy_is_nil: nil,
    }

    actual_speeds = cases.transform_values do |spec|
      character = build_character(
        race: spec[:race],
        race_name: spec[:race_name],
        strength: spec[:str],
        items: spec.fetch(:items, []),
      )
      SheetCombatStats.new(character).speed[:calculated]
    end

    assert_equal expected_speeds, actual_speeds

    contained = build_character(race: human, strength: 8)
    pack = contained.character_items.build(name: "Backpack", equipment: srd_equipment("equipment/backpack"))
    contained.character_items.build(name: "Chain mail", equipment: chain, equipped: true, container_item: pack)

    assert_equal 30, SheetCombatStats.new(contained).speed[:calculated]
  end

  test "speed applies Fast Movement, Monk Unarmored Movement and walk overrides" do
    human = srd_race("human")
    monk = CatalogClass.find_by!(content_source: @source, external_key: "monk")
    fighter = CatalogClass.find_by!(content_source: @source, external_key: "fighter")
    homebrew_monk = CatalogClass.create!(
      content_source: @homebrew,
      external_key: "monk",
      name: "Monk",
      hit_die: 8,
      data: { "levels" => [ { "level" => 6, "class_specific" => { "unarmored_movement" => 15 } } ] },
    )
    homebrew_fast = homebrew_feature("fast-movement", "Fast movement", 5)
    homebrew_unarmored_move = homebrew_feature("unarmored-movement-1", "Unarmored movement", 2)
    leather = srd_equipment("equipment/leather-armor")
    scale = srd_equipment("equipment/scale-mail")
    chain = srd_equipment("equipment/chain-mail")
    shield = srd_equipment("equipment/shield")
    acless_heavy = Equipment.create!(
      content_source: @homebrew,
      external_key: "equipment/unfinished-plate",
      name: "Unfinished plate",
      data: { "armor_category" => "Heavy", "str_minimum" => 13 },
    )
    acless_shield = Equipment.create!(
      content_source: @homebrew,
      external_key: "equipment/unfinished-shield",
      name: "Unfinished shield",
      data: { "armor_category" => "Shield" },
    )

    cases = {
      fast_movement_unarmored: { race: human, features: [ "fast-movement" ] },
      fast_movement_medium_and_shield: {
        race: human,
        features: [ "fast-movement" ],
        items: [ { equipment: scale, equipped: true }, { equipment: shield, equipped: true } ],
      },
      fast_movement_disabled_in_heavy: {
        race: human,
        str: 14,
        features: [ "fast-movement" ],
        items: [ { equipment: chain, equipped: true } ],
      },
      acless_heavy_disables_fast_movement_and_applies_penalty: {
        race: human,
        str: 12,
        features: [ "fast-movement" ],
        items: [ { equipment: acless_heavy, equipped: true } ],
      },
      homebrew_fast_movement_ignored: { race: human, raw_features: [ homebrew_fast ] },
      monk_level_1: { race: human, features: [ "unarmored-movement-1" ], classes: [ { catalog_class: monk, level: 1 } ] },
      monk_level_2: { race: human, features: [ "unarmored-movement-1" ], classes: [ { catalog_class: monk, level: 2 } ] },
      monk_multiclass_uses_monk_level: {
        race: human,
        features: [ "unarmored-movement-1" ],
        classes: [ { catalog_class: monk, level: 2 }, { catalog_class: fighter, level: 4 } ],
      },
      monk_level_6: { race: human, features: [ "unarmored-movement-1" ], classes: [ { catalog_class: monk, level: 6 } ] },
      monk_level_10: { race: human, features: [ "unarmored-movement-2" ], classes: [ { catalog_class: monk, level: 10 } ] },
      monk_level_14: { race: human, features: [ "unarmored-movement-2" ], classes: [ { catalog_class: monk, level: 14 } ] },
      monk_level_18: { race: human, features: [ "unarmored-movement-2" ], classes: [ { catalog_class: monk, level: 18 } ] },
      monk_disabled_with_armor: {
        race: human,
        features: [ "unarmored-movement-1" ],
        classes: [ { catalog_class: monk, level: 6 } ],
        items: [ { equipment: leather, equipped: true } ],
      },
      monk_disabled_with_acless_armor: {
        race: human,
        str: 14,
        features: [ "unarmored-movement-1" ],
        classes: [ { catalog_class: monk, level: 6 } ],
        items: [ { equipment: acless_heavy, equipped: true } ],
      },
      monk_disabled_with_shield: {
        race: human,
        features: [ "unarmored-movement-1" ],
        classes: [ { catalog_class: monk, level: 6 } ],
        items: [ { equipment: shield, equipped: true } ],
      },
      monk_disabled_with_acless_shield: {
        race: human,
        features: [ "unarmored-movement-1" ],
        classes: [ { catalog_class: monk, level: 6 } ],
        items: [ { equipment: acless_shield, equipped: true } ],
      },
      monk_without_srd_class_is_nil: {
        race: human,
        features: [ "unarmored-movement-1" ],
        classes: [ { catalog_class: homebrew_monk, level: 6 } ],
      },
      homebrew_monk_feature_ignored: {
        race: human,
        raw_features: [ homebrew_unarmored_move ],
        classes: [ { catalog_class: monk, level: 6 } ],
      },
      fast_and_unarmored_stack: {
        race: human,
        features: [ "fast-movement", "unarmored-movement-1" ],
        classes: [ { catalog_class: monk, level: 6 } ],
      },
    }

    expected_speeds = {
      fast_movement_unarmored: 40,
      fast_movement_medium_and_shield: 40,
      fast_movement_disabled_in_heavy: 30,
      acless_heavy_disables_fast_movement_and_applies_penalty: 20,
      homebrew_fast_movement_ignored: 30,
      monk_level_1: 30,
      monk_level_2: 40,
      monk_multiclass_uses_monk_level: 40,
      monk_level_6: 45,
      monk_level_10: 50,
      monk_level_14: 55,
      monk_level_18: 60,
      monk_disabled_with_armor: 30,
      monk_disabled_with_acless_armor: 30,
      monk_disabled_with_shield: 30,
      monk_disabled_with_acless_shield: 30,
      monk_without_srd_class_is_nil: nil,
      homebrew_monk_feature_ignored: 30,
      fast_and_unarmored_stack: 55,
    }

    actual_speeds = cases.transform_values do |spec|
      character = build_character(
        race: spec[:race],
        strength: spec[:str],
        features: spec.fetch(:features, []),
        raw_features: spec.fetch(:raw_features, []),
        classes: spec.fetch(:classes, []),
        items: spec.fetch(:items, []),
      )
      SheetCombatStats.new(character).speed[:calculated]
    end

    assert_equal expected_speeds, actual_speeds

    overridden = build_character(race: human, overrides: { "speed" => { "walk" => 35 } })
    zero_override = build_character(race: human, overrides: { "speed" => { "walk" => 0 } })
    override_without_race = build_character(race: nil, overrides: { "speed" => { "walk" => 25 } })
    empty_speed_override = build_character(race: human, overrides: { "speed" => {} })

    assert_equal({ value: 35, calculated: 30, override: 35 }, SheetCombatStats.new(overridden).speed)

    assert_equal({ value: 0, calculated: 30, override: 0 }, SheetCombatStats.new(zero_override).speed)

    assert_equal({ value: 25, calculated: nil, override: 25 }, SheetCombatStats.new(override_without_race).speed)

    assert_equal({ value: 30, calculated: 30, override: nil }, SheetCombatStats.new(empty_speed_override).speed)
  end

  private

  def srd_equipment(key)
    Equipment.find_by!(content_source: @source, external_key: key)
  end

  def srd_race(key)
    Race.find_by!(content_source: @source, external_key: key)
  end

  def homebrew_feature(key, name, level)
    Feature.create!(
      content_source: @homebrew,
      catalog_class: @homebrew_class,
      external_key: key,
      name: name,
      level: level,
    )
  end

  def build_character(strength: nil, dexterity: nil, constitution: nil, wisdom: nil, race: nil, race_name: nil,
    level: 0, classes: [], features: [], raw_features: [], items: [], overrides: {})
    character = Character.new(
      strength: strength,
      dexterity: dexterity,
      constitution: constitution,
      wisdom: wisdom,
      race: race,
      race_name: race_name,
      overrides: overrides,
    )
    character.character_classes.build(level: level) if level.positive?
    classes.each { |entry| character.character_classes.build(entry) }
    features.each do |key|
      character.character_features.build(feature: Feature.find_by!(content_source: @source, external_key: key))
    end
    raw_features.each { |feature| character.character_features.build(feature: feature) }
    items.each { |item| character.character_items.build({ name: item[:equipment]&.name || "Item" }.merge(item)) }
    character
  end
end
