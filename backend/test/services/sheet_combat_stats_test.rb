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
    @leather = srd_equipment("equipment/leather-armor")
    @scale = srd_equipment("equipment/scale-mail")
    @chain = srd_equipment("equipment/chain-mail")
    @shield = srd_equipment("equipment/shield")
    @human = srd_race("human")
    @acless_heavy = homebrew_equipment("unfinished-plate", "Unfinished plate",
      "armor_category" => "Heavy", "str_minimum" => 13)
    @acless_shield = homebrew_equipment("unfinished-shield", "Unfinished shield", "armor_category" => "Shield")
  end

  test "armor class calculates equipped light, medium, heavy armor and at most one shield" do
    zero_cap = homebrew_equipment("rigid-vest", "Rigid vest",
      "armor_category" => "Medium", "armor_class" => { "base" => 13, "dex_bonus" => true, "max_bonus" => 0 })
    tower_shield = homebrew_equipment("tower-shield", "Tower shield",
      "armor_category" => "Shield", "armor_class" => { "base" => 3, "dex_bonus" => false })

    cases = {
      light_with_dex: { dex: 16, equipped: [ @leather ] },
      light_missing_dex: { dex: nil, equipped: [ @leather ] },
      medium_capped_dex: { dex: 18, equipped: [ @scale ] },
      medium_negative_dex: { dex: 8, equipped: [ @scale ] },
      medium_missing_dex: { dex: nil, equipped: [ @scale ] },
      zero_cap_positive_dex: { dex: 16, equipped: [ zero_cap ] },
      zero_cap_negative_dex: { dex: 8, equipped: [ zero_cap ] },
      heavy_ignores_positive_dex: { dex: 18, equipped: [ @chain ] },
      heavy_ignores_negative_dex: { dex: 8, equipped: [ @chain ] },
      heavy_missing_dex: { dex: nil, equipped: [ @chain ] },
      heavy_and_shield: { dex: 10, equipped: [ @chain, @shield ] },
      unarmored_and_shield: { dex: 14, equipped: [ @shield ] },
      shield_without_base: { dex: nil, equipped: [ @shield ] },
      two_shields_take_highest: { dex: 14, equipped: [ @shield, tower_shield ] },
      unequipped_ignored: { dex: 14, items: [ { equipment: @chain, equipped: false }, { equipment: @shield, equipped: false } ] },
      manual_item_ignored: { dex: 14, items: [ { name: "Cloak", equipped: true } ] },
      two_armors_take_highest: { dex: 14, equipped: [ @leather, @chain ] },
      two_armors_reversed: { dex: 14, equipped: [ @chain, @leather ] },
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
      two_shields_take_highest: 15,
      unequipped_ignored: 12,
      manual_item_ignored: 12,
      two_armors_take_highest: 16,
      two_armors_reversed: 16,
    }

    actual_ac = cases.transform_values { |spec| SheetCombatStats.new(build_character(**spec)).armor_class[:calculated] }

    assert_equal expected_ac, actual_ac

    contained = build_character(dex: 14)
    pack = contained.character_items.build(name: "Backpack", equipment: srd_equipment("equipment/backpack"))
    contained.character_items.build(name: "Chain mail", equipment: @chain, equipped: true, container_item: pack)
    contained.character_items.build(name: "Shield", equipment: @shield, equipped: true, container_item: pack)

    assert_equal 12, SheetCombatStats.new(contained).armor_class[:calculated]
  end

  test "armor class applies SRD unarmored formulas and Defense fighting style" do
    homebrew_draconic = homebrew_feature("draconic-resilience", "Draconic resilience", 1)
    homebrew_defense = homebrew_feature("fighter-fighting-style-defense", "Fighting style: Defense", 1)
    all_unarmored = %w[barbarian-unarmored-defense monk-unarmored-defense draconic-resilience]

    cases = {
      unarmored_base: { dex: 14 },
      unarmored_missing_dex: { dex: nil },
      barbarian_unarmored: { dex: 14, con: 16, features: %w[barbarian-unarmored-defense] },
      barbarian_with_shield: { dex: 14, con: 16, features: %w[barbarian-unarmored-defense], equipped: [ @shield ] },
      barbarian_missing_con_falls_back: { dex: 14, con: nil, features: %w[barbarian-unarmored-defense] },
      barbarian_negative_con_keeps_base: { dex: 14, con: 8, features: %w[barbarian-unarmored-defense] },
      monk_unarmored: { dex: 16, wis: 16, features: %w[monk-unarmored-defense] },
      monk_missing_wis_falls_back: { dex: 16, wis: nil, features: %w[monk-unarmored-defense] },
      monk_with_shield_disables_unarmored: { dex: 16, wis: 18, features: %w[monk-unarmored-defense], equipped: [ @shield ] },
      monk_with_acless_shield_disables_unarmored: { dex: 16, wis: 18, features: %w[monk-unarmored-defense], equipped: [ @acless_shield ] },
      draconic_unarmored: { dex: 14, features: %w[draconic-resilience] },
      draconic_with_shield: { dex: 14, features: %w[draconic-resilience], equipped: [ @shield ] },
      multiclass_picks_highest_no_shield: { dex: 14, con: 14, wis: 18, features: all_unarmored },
      multiclass_picks_highest_with_shield: { dex: 14, con: 14, wis: 18, features: all_unarmored, equipped: [ @shield ] },
      armor_disables_unarmored_formulas: { dex: 14, con: 18, wis: 18, features: all_unarmored, equipped: [ @leather ] },
      acless_armor_disables_unarmored_formulas: { dex: 14, wis: 18, features: %w[monk-unarmored-defense draconic-resilience], equipped: [ @acless_heavy ] },
      fighter_defense_with_armor: { dex: 14, features: %w[fighter-fighting-style-defense], equipped: [ @leather ] },
      paladin_defense_with_armor: { dex: 14, features: %w[fighting-style-defense], equipped: [ @leather ] },
      ranger_defense_with_armor: { dex: 14, features: %w[ranger-fighting-style-defense], equipped: [ @leather ] },
      defense_does_not_stack: { dex: 14, features: %w[fighter-fighting-style-defense fighting-style-defense], equipped: [ @leather ] },
      defense_requires_armor_not_shield: { dex: 14, features: %w[fighter-fighting-style-defense], equipped: [ @shield ] },
      homebrew_features_ignored: { dex: 14, features: [ homebrew_draconic, homebrew_defense ], equipped: [ @leather ] },
      homebrew_unarmored_ignored: { dex: 14, features: [ homebrew_draconic ] },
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

    actual_ac = cases.transform_values { |spec| SheetCombatStats.new(build_character(**spec)).armor_class[:calculated] }

    assert_equal expected_ac, actual_ac
  end

  test "armor class preserves calculated and override values including zero and nil calculated" do
    alarra = build_character(dex: 10, overrides: { "armor_class" => 19 }, equipped: [ @chain, @shield ])
    zero_override = build_character(dex: 14, overrides: { "armor_class" => 0 })
    kethra = build_character(dex: nil, overrides: { "armor_class" => 18 })
    derived = build_character(dex: 14)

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
      remarkable_athlete_odd_prof: { dex: 12, level: 8, features: %w[remarkable-athlete] },
      remarkable_athlete_prof_5: { dex: 12, level: 13, features: %w[remarkable-athlete] },
      jack_of_all_trades_odd_prof: { dex: 12, level: 8, features: %w[jack-of-all-trades] },
      jack_of_all_trades_even_prof: { dex: 12, level: 9, features: %w[jack-of-all-trades] },
      both_features_do_not_stack: { dex: 12, level: 8, features: %w[remarkable-athlete jack-of-all-trades] },
      half_feature_missing_dex: { dex: nil, level: 8, features: %w[remarkable-athlete] },
      half_feature_missing_level: { dex: 12, level: 0, features: %w[remarkable-athlete] },
      homebrew_athlete_ignored: { dex: 12, level: 8, features: [ homebrew_athlete ] },
    }

    expected_values = {
      positive_dex: 2,
      zero_dex: 0,
      negative_dex: -1,
      level_zero_with_dex: 2,
      missing_dex: nil,
      remarkable_athlete_odd_prof: 3,
      remarkable_athlete_prof_5: 4,
      jack_of_all_trades_odd_prof: 2,
      jack_of_all_trades_even_prof: 3,
      both_features_do_not_stack: 3,
      half_feature_missing_dex: nil,
      half_feature_missing_level: nil,
      homebrew_athlete_ignored: 1,
    }
    expected_initiative = expected_values.transform_values { |value| { value: value, calculated: value, override: nil } }
    actual_initiative = cases.transform_values { |spec| SheetCombatStats.new(build_character(**spec)).initiative }

    assert_equal expected_initiative, actual_initiative
  end

  test "speed derives from linked race and heavy armor Strength minimum with Dwarf exception" do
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
    plate = srd_equipment("equipment/plate-armor")
    medium_with_str = homebrew_equipment("bulky-hauberk", "Bulky hauberk",
      "armor_category" => "Medium",
      "armor_class" => { "base" => 14, "dex_bonus" => true, "max_bonus" => 2 },
      "str_minimum" => 13)

    cases = {
      human_base: { race: @human, str: 10 },
      gnome_base: { race: gnome, str: 8 },
      unlinked_race_only_name: { race: nil, race_name: "Dwarf", str: 16 },
      human_meets_chain_minimum: { race: @human, str: 13, equipped: [ @chain ] },
      human_below_chain_minimum: { race: @human, str: 12, equipped: [ @chain ] },
      human_below_plate_minimum: { race: @human, str: 14, equipped: [ plate ] },
      human_below_medium_minimum: { race: @human, str: 12, equipped: [ medium_with_str ] },
      srd_dwarf_below_medium_minimum: { race: dwarf, str: 12, equipped: [ medium_with_str ] },
      penalty_clamps_at_zero: { race: slow_race, str: 8, equipped: [ @chain ] },
      unequipped_heavy_no_penalty: { race: @human, str: 8, items: [ { equipment: @chain, equipped: false } ] },
      srd_dwarf_ignores_heavy_penalty: { race: dwarf, str: 8, equipped: [ plate ] },
      srd_dwarf_missing_str_keeps_speed: { race: dwarf, str: nil, equipped: [ @chain ] },
      homebrew_dwarf_takes_penalty: { race: homebrew_dwarf, str: 8, equipped: [ @chain ] },
      human_missing_str_in_heavy_is_nil: { race: @human, str: nil, equipped: [ @chain ] },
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

    actual_speeds = cases.transform_values { |spec| SheetCombatStats.new(build_character(**spec)).speed[:calculated] }

    assert_equal expected_speeds, actual_speeds

    contained = build_character(race: @human, str: 8)
    pack = contained.character_items.build(name: "Backpack", equipment: srd_equipment("equipment/backpack"))
    contained.character_items.build(name: "Chain mail", equipment: @chain, equipped: true, container_item: pack)

    assert_equal 30, SheetCombatStats.new(contained).speed[:calculated]
  end

  test "speed applies Fast Movement, Monk Unarmored Movement and walk overrides" do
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

    cases = {
      fast_movement_unarmored: { race: @human, features: %w[fast-movement] },
      fast_movement_medium_and_shield: { race: @human, features: %w[fast-movement], equipped: [ @scale, @shield ] },
      fast_movement_disabled_in_heavy: { race: @human, str: 14, features: %w[fast-movement], equipped: [ @chain ] },
      acless_heavy_disables_fast_movement_and_applies_penalty: { race: @human, str: 12, features: %w[fast-movement], equipped: [ @acless_heavy ] },
      homebrew_fast_movement_ignored: { race: @human, features: [ homebrew_fast ] },
      monk_level_1: { race: @human, features: %w[unarmored-movement-1], classes: { monk => 1 } },
      monk_level_2: { race: @human, features: %w[unarmored-movement-1], classes: { monk => 2 } },
      monk_multiclass_uses_monk_level: { race: @human, features: %w[unarmored-movement-1], classes: { monk => 2, fighter => 4 } },
      monk_level_6: { race: @human, features: %w[unarmored-movement-1], classes: { monk => 6 } },
      monk_level_10: { race: @human, features: %w[unarmored-movement-2], classes: { monk => 10 } },
      monk_level_14: { race: @human, features: %w[unarmored-movement-2], classes: { monk => 14 } },
      monk_level_18: { race: @human, features: %w[unarmored-movement-2], classes: { monk => 18 } },
      monk_disabled_with_armor: { race: @human, features: %w[unarmored-movement-1], classes: { monk => 6 }, equipped: [ @leather ] },
      monk_disabled_with_acless_armor: { race: @human, str: 14, features: %w[unarmored-movement-1], classes: { monk => 6 }, equipped: [ @acless_heavy ] },
      monk_disabled_with_shield: { race: @human, features: %w[unarmored-movement-1], classes: { monk => 6 }, equipped: [ @shield ] },
      monk_disabled_with_acless_shield: { race: @human, features: %w[unarmored-movement-1], classes: { monk => 6 }, equipped: [ @acless_shield ] },
      monk_without_srd_class_is_nil: { race: @human, features: %w[unarmored-movement-1], classes: { homebrew_monk => 6 } },
      homebrew_monk_feature_ignored: { race: @human, features: [ homebrew_unarmored_move ], classes: { monk => 6 } },
      fast_and_unarmored_stack: { race: @human, features: %w[fast-movement unarmored-movement-1], classes: { monk => 6 } },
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

    actual_speeds = cases.transform_values { |spec| SheetCombatStats.new(build_character(**spec)).speed[:calculated] }

    assert_equal expected_speeds, actual_speeds

    overridden = build_character(race: @human, overrides: { "speed" => { "walk" => 35 } })
    zero_override = build_character(race: @human, overrides: { "speed" => { "walk" => 0 } })
    override_without_race = build_character(race: nil, overrides: { "speed" => { "walk" => 25 } })
    empty_speed_override = build_character(race: @human, overrides: { "speed" => {} })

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

  def homebrew_equipment(slug, name, data)
    Equipment.create!(content_source: @homebrew, external_key: "equipment/#{slug}", name: name, data: data)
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

  def build_character(str: nil, dex: nil, con: nil, wis: nil, race: nil, race_name: nil,
    level: 0, classes: {}, features: [], equipped: [], items: [], overrides: {})
    character = Character.new(
      strength: str,
      dexterity: dex,
      constitution: con,
      wisdom: wis,
      race: race,
      race_name: race_name,
      overrides: overrides,
    )
    character.character_classes.build(level: level) if level.positive?
    classes.each { |catalog_class, class_level| character.character_classes.build(catalog_class: catalog_class, level: class_level) }
    features.each do |entry|
      feature = entry.is_a?(String) ? Feature.find_by!(content_source: @source, external_key: entry) : entry
      character.character_features.build(feature: feature)
    end
    equipped.each { |equipment| character.character_items.build(name: equipment.name, equipment: equipment, equipped: true) }
    items.each { |item| character.character_items.build({ name: item[:equipment]&.name || "Item" }.merge(item)) }
    character
  end
end
