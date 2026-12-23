require "test_helper"

class SheetActionsTest < ActiveSupport::TestCase
  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @alarra = Character.find_by!(name: "Alarra Vane")
  end

  test "manual actions show saved numbers before player text" do
    character = Character.find_by!(name: "Kethra Ironsong")
    character.character_actions.create!(name: "Slash", action_type: "bonus_action",
      state: { attack_bonus: 7, damage: "1d6", damage_type: "slashing", reach: 5, display_text: "Once per turn" })
    character.character_actions.create!(name: "Throw", action_type: "reaction",
      state: { range_normal: 20, range_long: 60, save_dc: 14 })
    rows = actions_for(character).index_by { |row| row[:name] }

    assert_equal "+7 to hit, 1d6 slashing, 5 ft, Once per turn", rows["Slash"][:summary]

    assert_equal "DC 14, 20/60 ft", rows["Throw"][:summary]
  end

  test "sparse sheets include common actions and preserve manual actions in their groups" do
    character = Character.find_by!(name: "Kethra Ironsong")
    character.character_actions.create!(name: "Signal", action_type: "other", state: { display_text: "Wave" })
    character.character_actions.create!(name: "Parry", action_type: "reaction")
    rows = actions_for(character)

    assert_equal [ "Common actions", "Parry", "Signal" ], rows.pluck(:name)

    assert_equal %w[action reaction no_action], rows.pluck(:type)

    assert_equal "Wave", rows.last[:summary]
  end

  test "standard actions use highest Extra attack, first melee and distinct ready spells" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    { 1 => %w[Two twice], 2 => [ "Three", "three times" ], 3 => [ "Four", "four times" ] }.each do |tier, (count, times)|
      feature = Feature.find_by!(external_key: "extra-attack-#{tier}")
      thorn.character_features.create!(name: feature.name, feature: feature) if tier > 1
      actions, features = play_and_character(thorn.reload)

      assert_equal "#{count} attacks, plus a special attack", actions.first[:summary]

      # Retained lower tiers repeat the sheet's attack count rather than contradicting Play.
      assert_equal [ "Attack #{times} with the Attack action" ], feature_lines(features, "Extra attack")
    end

    @brenna.character_spells.find_by!(name: "Fireball").update!(prepared: false)
    rows = actions_for(@brenna).index_by { |row| row[:kind] }

    assert_equal "Seven known, one slot left", rows["cast_a_spell"][:summary]

    assert_equal "Pact blade, +5 to hit", rows["opportunity_attack"][:summary]
  end

  test "spell actions require own uses or a recurring concentration action and scale healing" do
    @brenna.character_effects.where(is_concentration: true).destroy_all
    @brenna.character_features.create!(name: "Disciple of life", feature: Feature.find_by!(external_key: "disciple-of-life"))
    @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 1).update!(cast_at_level: 3)
    spells = actions_for(@brenna.reload).select { |row| row[:kind] == "spell" }

    assert_equal [ "Cure wounds" ], spells.pluck(:name)

    assert_equal "Touch, heals 3d8+6. Two ways to cast.", spells.first[:summary]

    @brenna.character_resources.where(key: %w[magic_initiate ring_of_spell_storing]).destroy_all
    assert_not_includes actions_for(@brenna.reload).pluck(:kind), "spell"
  end

  test "limited spell actions use and count only castable paths" do
    @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 1).update!(prepared: false)
    ring = @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 2)
    ring.update!(spellcasting_ability: "wis", prepared: false, roles: [ "always_prepared" ])
    action = actions_for(@brenna.reload).find { |row| row[:name] == "Cure wounds" }

    assert_equal "Touch, heals 2d8+1", action.fetch(:summary)

    assert_empty action.fetch(:marks)

    ring.update!(roles: [])
    assert_not_includes actions_for(@brenna.reload).pluck(:name), "Cure wounds"
  end

  test "a disabled ring leaves only the feat path, even when the feat is spent" do
    @brenna.character_resources.find_by!(key: "ring_of_spell_storing").update!(maximum_override: 0)
    feat = @brenna.character_resources.find_by!(key: "magic_initiate")
    feat.update!(current: 0)
    sheet = CharacterSheet.new(@brenna.reload).to_h
    action = sheet[:actions].find { |row| row[:name] == "Cure wounds" }
    spell = sheet[:spells].find { |row| row[:name] == "Cure wounds" }

    assert_equal "Touch, heals 1d8+1", action.fetch(:summary)

    assert_empty action.fetch(:marks)

    assert_equal feat.id.to_s, spell.fetch(:paths).sole.fetch(:uses_resource_id)
  end

  test "a level correction hides actions that spend a disabled class pool" do
    @alarra.character_classes.first.update!(level: 1)
    sheet = CharacterSheet.new(@alarra.reload).to_h
    slots = sheet[:resources].select { |row| row[:kind] == "spell_slots" }

    assert_equal [ 1 ], slots.pluck(:slot_level)

    assert_equal [ slots.sole.fetch(:id) ], sheet[:spellcasting].first.fetch(:resource_ids)

    assert_not_includes sheet[:actions].pluck(:name), "Turn undead"

    assert_not_includes sheet[:actions].pluck(:name), "Preserve life"
  end

  test "recurring spell actions follow the active path and its repeat cost" do
    vesper = Character.find_by!(name: "Vesper Quill")
    sphere = vesper.character_spells.find_by!(name: "Flaming sphere")
    vesper.character_effects.create!(effect_key: "sphere", name: sphere.name, is_concentration: true,
      source_instance_key: SecureRandom.uuid, source_kind: "character_spell", source_character: vesper, source_character_spell: sphere)
    row = actions_for(vesper).find { |action| action[:name] == sphere.name }

    assert_equal "bonus_action", row&.dig(:type)

    assert_equal "Active", row.dig(:marks, 0, :label)
  end

  test "older feature tiers do not duplicate Turn undead or overshadow CR 1" do
    %w[channel-divinity-turn-undead destroy-undead-cr-1-or-below].each do |key|
      feature = Feature.find_by!(external_key: key)
      @alarra.character_features.create!(feature: feature, name: feature.name)
    end
    actions, features = play_and_character(@alarra.reload)
    turns = actions.select { |row| row[:name] == "Turn undead" }

    assert_equal [ "Wis save 15, destroys CR 1 and below" ], turns.pluck(:summary)

    assert_equal [ "Turn destroys CR 1 and below" ], feature_lines(features, "Destroy undead")
  end

  test "Play and the Character tab agree on Extra attack and Destroy undead after only a class level changes" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    thorn.character_classes.first.update!(level: 11)
    actions, features = play_and_character(thorn.reload)

    assert_equal "Three attacks, plus a special attack", actions.first[:summary]

    assert_equal [ "Attack three times with the Attack action" ], feature_lines(features, "Extra attack")

    @alarra.character_classes.first.update!(level: 11)
    actions, features = play_and_character(@alarra.reload)

    assert_equal "Wis save 16, destroys CR 2 and below", actions.find { |row| row[:name] == "Turn undead" }[:summary]

    assert_equal [ "Turn destroys CR 2 and below" ], feature_lines(features, "Destroy undead")
  end

  test "Portent counts the Wizard's pool even after another class's pool with the same key" do
    vesper = Character.find_by!(name: "Vesper Quill")
    vesper.character_resources.find_by!(key: "portent").destroy!
    vesper.character_resources.create!(character_class: vesper.character_classes.find_by!(name: "Rogue"),
      key: "portent", name: "Keep me", current: 0, reset_on: "manual")
    # Reseeding recreates the Wizard's pool after the Rogue's, so a first-match lookup finds the wrong one.
    capture_io { load Rails.root.join("db/seeds/character_list.rb") }
    portent = actions_for(vesper.reload).find { |row| row[:name] == "Portent" }

    assert_equal "Swap a roll for a foretold d20, 1 of 2 left", portent[:summary]
  end

  test "Second wind and Action surge count the Fighter's pools when saved without origins" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    thorn.character_features.where(name: [ "Second wind", "Action surge" ]).update_all(origins: [])
    rows = actions_for(thorn).index_by { |row| row[:name] }

    assert_equal "Heal 1d10+8, 1 of 1 left", rows["Second wind"][:summary]

    assert_equal "One extra action, 1 of 1 left", rows["Action surge"][:summary]
  end

  test "feature values follow cleric level, effective save and Destroy undead tier" do
    klass = @alarra.character_classes.first
    @alarra.character_features.find_by!(name: "Destroy undead").update!(
      feature: Feature.find_by!(external_key: "destroy-undead-cr-2-or-below"))
    klass.update!(level: 11, spell_save_dc_override: 19)
    rows = actions_for(@alarra.reload).index_by { |row| row[:name] }

    assert_equal "Wis save 19, destroys CR 2 and below", rows["Turn undead"][:summary]

    assert_equal "Heal 55 hit points, split within 30 ft", rows["Preserve life"][:summary]
  end

  test "feature actions scale with the relevant class and resources" do
    @brenna.character_classes.first.update!(level: 9)
    rows = actions_for(@brenna.reload)

    assert_equal "13 temporary hit points after dropping a foe", rows.last[:summary]

    thorn = Character.find_by!(name: "Thorn Grimsby")
    thorn.character_classes.first.update!(level: 17)
    thorn.character_resources.find_by!(key: "second_wind").update!(current: 0)
    rows = actions_for(thorn.reload).index_by { |row| row[:name] }

    assert_equal "Heal 1d10+17, 0 of 1 left", rows["Second wind"][:summary]

    assert_equal "One extra action, 1 of 2 left", rows["Action surge"][:summary]

    vesper = Character.find_by!(name: "Vesper Quill")
    vesper.character_classes.find_by!(name: "Rogue").update!(level: 3)

    assert_equal "2d6 extra, once a turn", actions_for(vesper.reload).last[:summary]
  end

  test "feature actions share the Character tab's line, including a single temporary hit point" do
    @brenna.character_classes.first.update!(level: 1)
    @brenna.update!(charisma: 6)
    action = actions_for(@brenna.reload).find { |row| row[:name] == "Dark One's blessing" }
    feature = SheetFeatures.new(CharacterSheet.new(@brenna)).feature_groups.flat_map { |group| group[:features] }
      .find { |row| row[:name] == "Dark One's blessing" }

    assert_equal "1 temporary hit point after dropping a foe", action[:summary]

    assert_equal feature[:summary], action[:summary]
  end

  test "non-fighter Extra attack and Thirsting blade grant an Attack action" do
    keys = %w[barbarian-extra-attack monk-extra-attack paladin-extra-attack ranger-extra-attack]
    (keys + [ "eldritch-invocation-thirsting-blade" ]).each do |key|
      feature = Feature.find_by!(external_key: key)
      grant = @brenna.character_features.create!(name: feature.name, feature: feature)
      row = actions_for(@brenna.reload).first

      assert_equal "attack", row[:kind], key

      assert_match(/Two attacks/, row[:summary])

      grant.destroy!
    end
  end

  test "a touch cantrip alone cannot make an opportunity attack" do
    vesper = Character.find_by!(name: "Vesper Quill")
    vesper.character_items.find_by!(name: "Dagger").destroy!
    spell = Spell.find_by!(external_key: "shocking-grasp")
    vesper.character_spells.create!(spell: spell, name: spell.name, access_key: "touch", prepared: true)

    assert_not_includes actions_for(vesper).pluck(:kind), "opportunity_attack"
  end

  test "repeat actions use the active spell only and the repeat cost instead of the casting time" do
    effect = @brenna.character_effects.find_by!(is_concentration: true)
    costs = {
      "action" => %w[detect-thoughts call-lightning vampiric-touch flame-blade levitate telekinesis eyebite sunbeam
        alter-self animal-shapes arcane-eye clairvoyance control-water detect-magic dominate-beast dominate-monster
        dominate-person major-image mislead project-image shapechange silent-image moonbeam],
      "bonus_action" => %w[hunters-mark gust-of-wind animate-objects arcane-hand compulsion dancing-lights
        expeditious-retreat heat-metal arcane-sword],
    }
    costs.each do |type, keys|
      keys.each do |key|
        spell = Spell.find_by!(external_key: key)
        path = @brenna.character_spells.create!(spell: spell, name: spell.name, access_key: key)
        effect.update!(source_character_spell: path)
        active = actions_for(@brenna.reload).select { |row| row[:marks].pluck(:label).include?("Active") }

        assert_equal [ spell.name ], active.pluck(:name), key

        assert_equal type, active.first[:type], key

        assert_predicate active.first[:summary], :present?
      end
    end
  end

  test "limited spells distinguish reactions, bonus actions and long casting times" do
    path = @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 1)
    { "healing-word" => "bonus_action", "hellish-rebuke" => "reaction", "find-familiar" => "action" }.each do |key, type|
      spell = Spell.find_by!(external_key: key)
      path.update!(spell: spell, name: spell.name)
      row = actions_for(@brenna.reload).find { |action| action[:name] == spell.name }

      assert_equal type, row[:type]

      assert_includes row[:summary], "1 hour" if key == "find-familiar"
    end
  end

  test "limited spell ranges abbreviate feet and preserve other units" do
    assert_equal "1 mile", limited_summary("meteor-swarm")

    assert_equal "60 ft", limited_summary("hellish-rebuke")

    assert_equal "60 ft, heals 1d4+1", limited_summary("healing-word")
  end

  test "False life grants temporary hit points" do
    assert_equal "Self, gives 1d4+4 temporary hit points", limited_summary("false-life")
  end

  test "Disciple of life increases healing but not temporary hit points" do
    @brenna.character_features.create!(name: "Disciple of life", feature: Feature.find_by!(external_key: "disciple-of-life"))

    assert_equal "Self, gives 1d4+4 temporary hit points", limited_summary("false-life")

    assert_equal "60 ft, heals 1d4+4", limited_summary("healing-word")
  end

  test "Disciple of life adds to a spell's flat healing" do
    assert_equal "60 ft, heals 70", limited_summary("heal")

    assert_equal "1 minute, Touch, heals 4d8+15", limited_summary("regenerate")

    @brenna.character_features.create!(name: "Disciple of life", feature: Feature.find_by!(external_key: "disciple-of-life"))

    assert_equal "60 ft, heals 78", limited_summary("heal")

    assert_equal "1 minute, Touch, heals 4d8+24", limited_summary("regenerate")
  end

  # Both tabs from one sheet read: Play's actions and the Character tab's top-level feature rows.
  def play_and_character(character)
    sheet = CharacterSheet.new(character).to_h
    [ sheet[:actions], sheet[:feature_groups].flat_map { |group| group[:features] } ]
  end

  # Distinct summaries of every feature row named with the prefix, such as each retained Extra attack tier.
  def feature_lines(features, prefix)
    features.select { |row| row[:name].start_with?(prefix) }.pluck(:summary).uniq
  end

  def actions_for(character)
    SheetActions.new(CharacterSheet.new(character)).actions
  end

  def limited_summary(key)
    spell = Spell.find_by!(external_key: key)
    @limited_path ||= @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 1)
    @limited_path.update!(spell: spell, name: spell.name, level: spell.level, cast_at_level: spell.level)
    actions_for(@brenna.reload).find { |row| row[:name] == spell.name }.fetch(:summary)
  end

  test "limited healing uses the dedicated grant even after an older class grant" do
    spell = Spell.find_by!(external_key: "cure-wounds")
    @brenna.character_spells.find_by!(name: "Fireball").update!(spell: spell, name: spell.name, level: 1)
    row = actions_for(@brenna).find { |action| action[:name] == spell.name }

    assert_equal "Touch, heals 1d8+1. Three ways to cast.", row[:summary]
  end

  test "feature order follows class, group and saved position before database id" do
    vesper = Character.find_by!(name: "Vesper Quill")
    vesper.character_features.find_by!(name: "Portent").update!(position: 0)
    vesper.character_features.find_by!(name: "Sneak attack").update!(position: 99)
    # Reverse class order relative to both creation order and saved feature positions.
    vesper.character_classes.find_by!(name: "Wizard").update!(position: 3)
    assert_equal [ "Sneak attack", "Portent" ], actions_for(vesper).last(2).pluck(:name)

    @brenna.character_features.find_by!(name: "Dark One's blessing").update!(position: 0)
    assert_equal [ "Devil's sight", "Dark One's blessing" ], actions_for(@brenna).last(2).pluck(:name)

    # Both class grants become Turn undead. The later record is first by saved position.
    channel = @alarra.character_features.find_by!(name: "Channel divinity")
    turn = channel.dup
    turn.update!(position: 0, feature: Feature.find_by!(external_key: "channel-divinity-turn-undead"))
    assert_equal "feature-#{turn.id}", actions_for(@alarra.reload)[1][:id]

    @alarra.character_features.find_by!(name: "Preserve life").update!(position: 0)
    assert_equal [ "Turn undead", "Preserve life" ], actions_for(@alarra.reload)[1, 2].pluck(:name)
  end
end
