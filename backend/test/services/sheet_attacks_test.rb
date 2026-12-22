require "test_helper"

class SheetAttacksTest < ActiveSupport::TestCase
  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
  end

  test "Dueling applies to the same weapon for all three SRD fighting styles" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    style = thorn.character_features.find_by!(name: "Fighting style: Dueling")
    %w[fighting-style-dueling ranger-fighting-style-dueling fighter-fighting-style-dueling].each do |key|
      style.update!(feature: Feature.find_by!(external_key: key))
      rows = SheetAttacks.new(CharacterSheet.new(thorn.reload)).attacks

      assert_equal %w[1d8+6 1d6+4], rows.map { |row| row.dig(:damage, 0, :dice) }, key
    end
  end

  test "weapon order, reach, training and Dueling with a second weapon" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    axe = thorn.character_items.find_by!(name: "Handaxe")
    axe.update!(equipped: true, equipped_slot: "in_hand")
    lance = Equipment.find_by!(external_key: "equipment/lance")
    thorn.character_items.create!(equipment: lance, position: 0, name: "Lance")
    rows = SheetAttacks.new(CharacterSheet.new(thorn)).attacks

    assert_equal %w[Warhammer Handaxe Lance], rows.pluck(:name)

    assert_equal "1d8+4", rows.first.dig(:damage, 0, :dice)

    assert_equal 10, rows.last[:reach]

    assert_equal "disadvantage within 5 ft", rows.last[:summary]

    axe.update!(container_item: thorn.character_items.find_by!(name: "Explorer's pack"), equipped: false)
    thorn.character_proficiencies.where(category: "weapon").destroy_all
    rows = SheetAttacks.new(CharacterSheet.new(thorn.reload)).attacks

    assert_equal %w[Warhammer Lance], rows.pluck(:name)

    assert_equal 4, rows.last[:attack_bonus]
  end

  test "manual, weapon and spell attacks match each complete contract table" do
    %w[brenna alarra thorn vesper].each do |name|
      sheet = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read, symbolize_names: true)
      rows = SheetAttacks.new(CharacterSheet.new(Character.find_by!(name: sheet[:name]))).attacks

      assert_equal sheet[:attacks].map { |row| row.except(:id) }, rows.map { |row| row.except(:id) }

      assert_equal rows.size, rows.pluck(:id).compact.uniq.size
    end
  end

  test "spell paths keep oldest grant order but only ready paths supply rolls and upcast levels" do
    warlock = @brenna.character_classes.first
    first = @brenna.character_spells.find_by!(name: "Eldritch blast")
    first.update!(prepared: false)
    first.dup.update!(access_key: "later", roles: [ "always_prepared" ], spell_attack_bonus_override: 10)
    %w[arcane-sword moonbeam heat-metal flaming-sphere].each do |key|
      spell = Spell.find_by!(external_key: key)
      @brenna.character_spells.create!(name: spell.name, spell: spell, character_class: warlock,
        access_key: key, prepared: key != "flaming-sphere", cast_at_level: key == "moonbeam" ? 4 : nil)
    end
    rows = SheetAttacks.new(CharacterSheet.new(@brenna.reload)).attacks.drop(2)

    assert_equal [ "Eldritch blast", "Chill touch", "Sacred flame", "Heat metal", "Moonbeam", "Arcane sword" ], rows.pluck(:name)

    assert_equal 10, rows.first[:attack_bonus]

    assert_equal [ "at 3rd", "at 4th" ], rows[3, 2].pluck(:summary)

    assert_equal %w[3d8 4d10], rows[3, 2].map { |row| row.dig(:damage, 0, :dice) }
  end

  test "spell cantrip tiers and independent blast invocations" do
    @brenna.character_features.where(name: [ "Agonizing blast", "Repelling blast" ]).destroy_all
    klass = @brenna.character_classes.first
    { 1 => "one beam", 5 => "two beams", 11 => "three beams", 17 => "four beams" }.each_with_index do |(level, beams), i|
      klass.update!(level: level)
      blast, chill = SheetAttacks.new(CharacterSheet.new(@brenna.reload)).attacks.drop(2)

      assert_equal beams, blast[:summary]

      assert_equal "1d10", blast.dig(:damage, 0, :dice)

      assert_equal "#{i + 1}d8", chill.dig(:damage, 0, :dice)
    end
  end

  test "Dueling only counts weapons in hand and excludes ranged and two-handed attacks" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    hammer = thorn.character_items.find_by!(name: "Warhammer")
    thorn.character_items.find_by!(name: "Handaxe").update!(equipped: true, equipped_slot: "belt")

    assert_equal "1d8+6", SheetAttacks.new(CharacterSheet.new(thorn)).attacks.first.dig(:damage, 0, :dice)

    hammer.update!(equipped_slot: "belt")
    assert_equal "1d8+4", SheetAttacks.new(CharacterSheet.new(thorn.reload)).attacks.first.dig(:damage, 0, :dice)

    { "sling" => "1d4+1", "greatsword" => "2d6+4", "dagger" => "1d4+6" }.each do |key, dice|
      hammer.update!(equipment: Equipment.find_by!(external_key: "equipment/#{key}"), equipped_slot: "in_hand")
      assert_equal dice, SheetAttacks.new(CharacterSheet.new(thorn.reload)).attacks.first.dig(:damage, 0, :dice), key
    end
  end

  test "ranged manual attacks retain single and long ranges and save DC alongside player text" do
    @brenna.character_actions.create!(name: "Breath", action_type: "attack",
      state: { range_normal: 5, save_dc: 14, display_text: "Half on success" })
    @brenna.character_actions.create!(name: "Bolt", action_type: "attack",
      state: { reach: 15, range_normal: 20, range_long: 60 })
    breath, bolt = SheetAttacks.new(CharacterSheet.new(@brenna)).attacks[1, 2]

    assert_nil breath[:reach]

    assert_equal({ normal: 5, long: nil }, breath[:range])

    assert_equal 15, bolt[:reach]

    assert_equal({ normal: 20, long: 60 }, bolt[:range])

    assert_equal "DC 14, Half on success", breath[:summary]
  end

  test "Produce flame uses its attack distance instead of Self" do
    spell = Spell.find_by!(external_key: "produce-flame")
    @brenna.character_spells.create!(name: spell.name, spell: spell, access_key: "flame", prepared: true)
    row = SheetAttacks.new(CharacterSheet.new(@brenna)).attacks.last

    assert_equal({ normal: 30, long: nil }, row[:range])
  end
end
