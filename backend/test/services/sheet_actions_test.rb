require "test_helper"

class SheetActionsTest < ActiveSupport::TestCase
  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @alarra = Character.find_by!(name: "Alarra Vane")
  end

  test "sparse sheets include common actions and preserve manual actions in their groups" do
    character = Character.find_by!(name: "Kethra Ironsong")
    character.character_actions.create!(name: "Signal", action_type: "other", state: { display_text: "Wave" })
    character.character_actions.create!(name: "Parry", action_type: "reaction")
    rows = SheetActions.new(character).actions

    assert_equal [ "Common actions", "Parry", "Signal" ], rows.pluck(:name)

    assert_equal %w[action reaction no_action], rows.pluck(:type)

    assert_equal "Wave", rows.last[:summary]
  end

  test "standard actions use highest Extra attack, first melee and distinct ready spells" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    { 1 => "Two", 2 => "Three", 3 => "Four" }.each do |tier, count|
      feature = Feature.find_by!(external_key: "extra-attack-#{tier}")
      thorn.character_features.create!(name: feature.name, feature: feature) if tier > 1
      rows = SheetActions.new(thorn.reload).actions

      assert_equal "#{count} attacks, plus a special attack", rows.first[:summary]
    end

    @brenna.character_spells.find_by!(name: "Fireball").update!(prepared: false)
    rows = SheetActions.new(@brenna).actions.index_by { |row| row[:kind] }

    assert_equal "Seven known, one slot left", rows["cast_a_spell"][:summary]

    assert_equal "Pact blade, +5 to hit", rows["opportunity_attack"][:summary]
  end

  test "spell actions require own uses or a recurring concentration action and scale healing" do
    @brenna.character_effects.where(is_concentration: true).destroy_all
    @brenna.character_features.create!(name: "Disciple of life", feature: Feature.find_by!(external_key: "disciple-of-life"))
    @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 1).update!(cast_at_level: 3)
    spells = SheetActions.new(@brenna.reload).actions.select { |row| row[:kind] == "spell" }

    assert_equal [ "Cure wounds" ], spells.pluck(:name)

    assert_equal "Touch, heals 3d8+6. Two ways to cast.", spells.first[:summary]

    @brenna.character_resources.where(key: %w[magic_initiate ring_of_spell_storing]).destroy_all
    assert_not_includes SheetActions.new(@brenna.reload).actions.pluck(:kind), "spell"
  end

  test "recurring spell actions follow the active path and its repeat cost" do
    vesper = Character.find_by!(name: "Vesper Quill")
    sphere = vesper.character_spells.find_by!(name: "Flaming sphere")
    vesper.character_effects.create!(effect_key: "sphere", name: sphere.name, is_concentration: true,
      source_instance_key: SecureRandom.uuid, source_kind: "character_spell", source_character: vesper, source_character_spell: sphere)
    row = SheetActions.new(vesper).actions.find { |action| action[:name] == sphere.name }

    assert_equal "bonus_action", row&.dig(:type)

    assert_equal "Active", row.dig(:marks, 0, :label)
  end

  test "older feature tiers do not duplicate Turn undead or overshadow CR 1" do
    %w[channel-divinity-turn-undead destroy-undead-cr-1-or-below].each do |key|
      feature = Feature.find_by!(external_key: key)
      @alarra.character_features.create!(feature: feature, name: feature.name)
    end
    turns = SheetActions.new(@alarra).actions.select { |row| row[:name] == "Turn undead" }

    assert_equal [ "Wis save 15, destroys CR 1 and below" ], turns.pluck(:summary)
  end

  test "feature values follow cleric level, effective save and Destroy undead tier" do
    klass = @alarra.character_classes.first
    @alarra.character_features.find_by!(name: "Destroy undead").update!(
      feature: Feature.find_by!(external_key: "destroy-undead-cr-2-or-below"))
    klass.update!(level: 11, spell_save_dc_override: 19)
    rows = SheetActions.new(@alarra.reload).actions.index_by { |row| row[:name] }

    assert_equal "Wis save 19, destroys CR 2 and below", rows["Turn undead"][:summary]

    assert_equal "Heal 55 hit points, split within 30 ft", rows["Preserve life"][:summary]
  end

  test "feature actions scale with the relevant class and resources" do
    @brenna.character_classes.first.update!(level: 9)
    rows = SheetActions.new(@brenna.reload).actions

    assert_equal "13 temporary hit points after dropping a foe", rows.last[:summary]

    thorn = Character.find_by!(name: "Thorn Grimsby")
    thorn.character_classes.first.update!(level: 17)
    thorn.character_resources.find_by!(key: "second_wind").update!(current: 0)
    rows = SheetActions.new(thorn.reload).actions.index_by { |row| row[:name] }

    assert_equal "Heal 1d10+17, 0 of 1 left", rows["Second wind"][:summary]

    assert_equal "One extra action, 1 of 2 left", rows["Action surge"][:summary]

    vesper = Character.find_by!(name: "Vesper Quill")
    vesper.character_classes.find_by!(name: "Rogue").update!(level: 3)

    assert_equal "2d6 extra, once a turn", SheetActions.new(vesper.reload).actions.last[:summary]
  end

  test "all action groups, summaries and marks match the four fixtures in order" do
    %w[brenna alarra thorn vesper].each do |name|
      sheet = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read, symbolize_names: true)
      rows = SheetActions.new(Character.find_by!(name: sheet[:name])).actions

      assert_equal sheet[:actions].map { |row| row.except(:id) }, rows.map { |row| row.except(:id) }

      assert_equal rows.size, rows.pluck(:id).compact.uniq.size
    end
  end
end
