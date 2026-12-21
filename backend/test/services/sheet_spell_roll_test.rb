require "test_helper"

class SheetSpellRollTest < ActiveSupport::TestCase
  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @alarra = Character.find_by!(name: "Alarra Vane")
  end

  test "Eldritch blast summary scales beams by level with Agonizing blast and omits push note" do
    warlock = @brenna.character_classes.first
    path = @brenna.character_spells.find_by!(name: "Eldritch blast")
    casting = SheetCasting.new(@brenna)

    expected_with_agonizing = {
      1 => "one beam, 1d10+4 force",
      5 => "two beams, 1d10+4 force each",
      11 => "three beams, 1d10+4 force each",
      17 => "four beams, 1d10+4 force each",
    }
    actual_with_agonizing = expected_with_agonizing.keys.index_with do |level|
      warlock.update!(level: level)
      SheetSpellRoll.new(path.reload, casting).damage_summary
    end

    assert_equal expected_with_agonizing, actual_with_agonizing

    @brenna.character_features.where(name: "Agonizing blast").destroy_all
    warlock.update!(level: 1)

    assert_equal "one beam, 1d10 force", SheetSpellRoll.new(path.reload, casting).damage_summary

    warlock.update!(level: 5)

    assert_equal "two beams, 1d10 force each", SheetSpellRoll.new(path.reload, casting).damage_summary
  end

  test "Scorching ray and Magic missile scale projectile counts and note upcast slot levels" do
    casting = SheetCasting.new(@brenna)
    ray = @brenna.character_spells.find_by!(name: "Scorching ray")
    expected_rays = {
      2 => "three rays, 2d6 fire each",
      3 => "four rays at 3rd, 2d6 fire each",
      9 => "ten rays at 9th, 2d6 fire each",
    }
    actual_rays = expected_rays.keys.index_with do |level|
      ray.update!(cast_at_level: level)
      SheetSpellRoll.new(ray, casting).damage_summary
    end

    assert_equal expected_rays, actual_rays

    missile_spell = Spell.find_by!(external_key: "magic-missile")
    missile = @brenna.character_spells.create!(name: missile_spell.name, spell: missile_spell,
      character_class: @brenna.character_classes.first, access_key: "test:magic-missile", prepared: true)
    expected_darts = {
      1 => "three darts, 1d4+1 force each",
      3 => "five darts at 3rd, 1d4+1 force each",
      9 => "11 darts at 9th, 1d4+1 force each",
    }
    actual_darts = expected_darts.keys.index_with do |level|
      missile.update!(cast_at_level: level)
      SheetSpellRoll.new(missile, casting).damage_summary
    end

    assert_equal expected_darts, actual_darts
  end

  test "Spirit guardians deals necrotic damage for evil alignments and radiant otherwise" do
    path = @alarra.character_spells.find_by!(name: "Spirit guardians")
    casting = SheetCasting.new(@alarra)
    expected = {
      "lawful_good" => "3d8 radiant",
      "neutral" => "3d8 radiant",
      nil => "3d8 radiant",
      "lawful_evil" => "3d8 necrotic",
      "neutral_evil" => "3d8 necrotic",
      "chaotic_evil" => "3d8 necrotic",
    }
    actual = expected.keys.index_with do |alignment|
      @alarra.update!(alignment: alignment)
      SheetSpellRoll.new(path.reload, casting).damage_summary
    end

    assert_equal expected, actual

    path.update!(cast_at_level: 5)

    assert_equal "5d8 necrotic", SheetSpellRoll.new(path, casting).damage_summary
  end

  test "MOD expressions substitute ability modifiers and return nil when ability is absent" do
    weapon = @alarra.character_spells.find_by!(name: "Spiritual weapon")
    casting = SheetCasting.new(@alarra)

    assert_equal "1d8+4 force", SheetSpellRoll.new(weapon, casting).damage_summary

    @alarra.update!(wisdom: 10)

    assert_equal "1d8 force", SheetSpellRoll.new(weapon.reload, casting).damage_summary

    @alarra.update!(wisdom: 8)

    assert_equal "1d8-1 force", SheetSpellRoll.new(weapon.reload, casting).damage_summary

    ring_cure = @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 2)
    brenna_casting = SheetCasting.new(@brenna)

    assert_nil SheetSpellRoll.new(ring_cure, brenna_casting).hit_point_summary

    ring_weapon = @brenna.character_spells.create!(name: "Spiritual weapon", spell: weapon.spell,
      access_key: "test:ring-weapon", prepared: true, cast_at_level: 2, spell_attack_bonus: 7)

    assert_nil SheetSpellRoll.new(ring_weapon, brenna_casting).damage

    heal_spell = Spell.find_by!(external_key: "heal")
    ring_heal = @brenna.character_spells.create!(name: heal_spell.name, spell: heal_spell,
      access_key: "test:ring-heal", prepared: true, cast_at_level: 6)

    assert_equal "heals 70", SheetSpellRoll.new(ring_heal, brenna_casting).hit_point_summary
  end

  test "damage returns nil without a damage type and SRD handlers ignore homebrew keys" do
    casting = SheetCasting.new(@brenna)
    %w[sleep prismatic-spray].each do |key|
      spell = Spell.find_by!(external_key: key)
      path = @brenna.character_spells.create!(name: spell.name, spell: spell, access_key: "test:#{key}", prepared: true)

      assert_nil SheetSpellRoll.new(path, casting).damage, key
    end

    homebrew = @brenna.user.homebrew_source
    fake_ray = Spell.create!(content_source: homebrew, external_key: "scorching-ray", name: "Scorching ray",
      level: 2, school: "evocation",
      data: { "casting_time" => "1 action", "range" => "120 feet", "duration" => "Instantaneous",
        "damage" => { "damage_type" => { "external_key" => "fire" }, "damage_at_slot_level" => { "2" => "2d6" } }, })
    fake_path = @brenna.character_spells.create!(name: fake_ray.name, spell: fake_ray,
      character_class: @brenna.character_classes.first, access_key: "test:hb-ray", prepared: true)

    assert_equal "2d6 fire", SheetSpellRoll.new(fake_path, casting).damage_summary

    fake_blast = Spell.create!(content_source: homebrew, external_key: "eldritch-blast", name: "Eldritch blast",
      level: 0, school: "evocation",
      data: { "casting_time" => "1 action", "range" => "120 feet", "duration" => "Instantaneous",
        "damage" => { "damage_type" => { "external_key" => "force" }, "damage_at_character_level" => { "1" => "1d10" } }, })
    fake_blast_path = @brenna.character_spells.create!(name: fake_blast.name, spell: fake_blast,
      character_class: @brenna.character_classes.first, access_key: "test:hb-blast", prepared: true)

    assert_equal "1d10 force", SheetSpellRoll.new(fake_blast_path, casting).damage_summary

    fake_guardians = Spell.create!(content_source: homebrew, external_key: "spirit-guardians", name: "Spirit guardians",
      level: 3, school: "conjuration",
      data: { "casting_time" => "1 action", "range" => "Self", "duration" => "Up to 10 minutes",
        "damage" => { "damage_at_slot_level" => { "3" => "3d8" } }, })
    fake_guardians_path = @brenna.character_spells.create!(name: fake_guardians.name, spell: fake_guardians,
      character_class: @brenna.character_classes.first, access_key: "test:hb-guardians", prepared: true)

    assert_nil SheetSpellRoll.new(fake_guardians_path, casting).damage

    fake_flame = Spell.create!(content_source: homebrew, external_key: "flame-strike", name: "Flame strike",
      level: 5, school: "evocation",
      data: { "casting_time" => "1 action", "range" => "60 feet", "duration" => "Instantaneous",
        "damage" => { "damage_type" => { "external_key" => "fire" }, "damage_at_slot_level" => { "5" => "4d6 + 4d6" } }, })
    fake_flame_path = @brenna.character_spells.create!(name: fake_flame.name, spell: fake_flame,
      character_class: @brenna.character_classes.first, access_key: "test:hb-flame-strike", prepared: true)

    assert_equal "4d6+4d6 fire", SheetSpellRoll.new(fake_flame_path, casting).damage_summary
  end

  test "Ice storm, Flame strike and Meteor swarm split both damage types at base and upcast levels" do
    cleric = @alarra.character_classes.first
    casting = SheetCasting.new(@alarra)
    cases = {
      [ "ice-storm", 4 ] => "2d8 bludgeoning + 4d6 cold",
      [ "ice-storm", 5 ] => "3d8 bludgeoning + 4d6 cold",
      [ "ice-storm", 9 ] => "7d8 bludgeoning + 4d6 cold",
      [ "flame-strike", 5 ] => "4d6 fire + 4d6 radiant",
      [ "flame-strike", 6 ] => "4d6 fire + 4d6 radiant + 1d6 fire or radiant",
      [ "flame-strike", 9 ] => "4d6 fire + 4d6 radiant + 4d6 fire or radiant",
      [ "meteor-swarm", 9 ] => "20d6 fire + 20d6 bludgeoning",
    }
    actual = cases.keys.index_with do |key, level|
      spell = Spell.find_by!(external_key: key)
      path = @alarra.character_spells.create!(name: spell.name, spell: spell, character_class: cleric,
        access_key: "test:split:#{key}:#{level}", prepared: true, cast_at_level: level)
      SheetSpellRoll.new(path, casting).damage_summary
    end

    assert_equal cases, actual
  end

  test "additive MOD terms resolve anywhere in damage and healing expressions and return nil without ability" do
    homebrew = @alarra.user.homebrew_source
    cleric = @alarra.character_classes.first
    casting = SheetCasting.new(@alarra)
    damage_cases = {
      "1d8 + MOD + 2" => "1d8+6 fire",
      "MOD" => "4 fire",
      "MOD + 1d8" => "1d8+4 fire",
      "1d8 + MOD - 1" => "1d8+3 fire",
    }
    damage_cases.each_with_index do |(expr, expected), index|
      spell = Spell.create!(content_source: homebrew, external_key: "test-mod-dmg-#{index}", name: "Mod dmg #{index}",
        level: 1, school: "evocation",
        data: { "casting_time" => "1 action", "range" => "60 feet", "duration" => "Instantaneous",
          "damage" => { "damage_type" => { "external_key" => "fire" }, "damage_at_slot_level" => { "1" => expr } }, })
      with_ability = @alarra.character_spells.create!(name: spell.name, spell: spell, character_class: cleric,
        access_key: "test:mod-dmg-able:#{index}", prepared: true)
      without_ability = @alarra.character_spells.create!(name: spell.name, spell: spell,
        access_key: "test:mod-dmg-fixed:#{index}", prepared: true, spell_save_dc: 15)

      assert_equal expected, SheetSpellRoll.new(with_ability, casting).damage_summary, expr

      assert_nil SheetSpellRoll.new(without_ability, casting).damage, expr
    end

    heal_cases = {
      "1d8 + MOD + 2" => "heals 1d8+9",
      "MOD" => "heals 7",
    }
    heal_cases.each_with_index do |(expr, expected), index|
      spell = Spell.create!(content_source: homebrew, external_key: "test-mod-heal-#{index}", name: "Mod heal #{index}",
        level: 1, school: "evocation",
        data: { "casting_time" => "1 action", "range" => "Touch", "duration" => "Instantaneous",
          "heal_at_slot_level" => { "1" => expr }, })
      with_ability = @alarra.character_spells.create!(name: spell.name, spell: spell, character_class: cleric,
        access_key: "test:mod-heal-able:#{index}", prepared: true)
      without_ability = @alarra.character_spells.create!(name: spell.name, spell: spell,
        access_key: "test:mod-heal-fixed:#{index}", prepared: true, spell_save_dc: 15)

      assert_equal expected, SheetSpellRoll.new(with_ability, casting).hit_point_summary, expr

      assert_nil SheetSpellRoll.new(without_ability, casting).hit_point_summary, expr
    end
  end
end
