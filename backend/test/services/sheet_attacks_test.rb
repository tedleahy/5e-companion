require "test_helper"

class SheetAttacksTest < ActiveSupport::TestCase
  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
  end

  test "weapon and manual rows match the attack table before spells" do
    %w[brenna alarra thorn vesper].each do |name|
      sheet = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read, symbolize_names: true)
      character = Character.find_by!(name: sheet[:name])
      expected = sheet[:attacks].take_while { |row| row[:reach] || row.dig(:range, :long) }
      actual = SheetAttacks.new(character).attacks.take(expected.size)

      assert_equal expected.map { |row| row.except(:id) }, actual.map { |row| row.except(:id) }
    end
  end

  test "weapon order, reach, training, missing scores and Dueling with a second weapon" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    axe = thorn.character_items.find_by!(name: "Handaxe")
    axe.update!(equipped: true, equipped_slot: "in_hand")
    lance = Equipment.find_by!(external_key: "equipment/lance")
    thorn.character_items.create!(equipment: lance, position: 0, name: "Lance")
    rows = SheetAttacks.new(thorn).attacks

    assert_equal %w[Warhammer Handaxe Lance], rows.pluck(:name)

    assert_equal "1d8+4", rows.first.dig(:damage, 0, :dice)

    assert_equal 10, rows.last[:reach]

    assert_equal "disadvantage within 5 ft", rows.last[:summary]

    axe.update!(container_item: thorn.character_items.find_by!(name: "Explorer's pack"), equipped: false)
    thorn.character_proficiencies.where(category: "weapon").destroy_all
    rows = SheetAttacks.new(thorn.reload).attacks

    assert_equal %w[Warhammer Lance], rows.pluck(:name)

    assert_equal 4, rows.last[:attack_bonus]

    thorn.strength = nil
    assert_nil SheetAttacks.new(thorn).attacks.last[:attack_bonus]
  end

  test "spell rows complete each contract attack table" do
    %w[brenna alarra thorn vesper].each do |name|
      sheet = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read, symbolize_names: true)
      rows = SheetAttacks.new(Character.find_by!(name: sheet[:name])).attacks

      assert_equal sheet[:attacks].map { |row| row.except(:id) }, rows.map { |row| row.except(:id) }

      assert_equal rows.size, rows.pluck(:id).compact.uniq.size
    end
  end

  test "spell paths keep oldest grant order but only ready paths supply rolls and upcast levels" do
    warlock = @brenna.character_classes.first
    first = @brenna.character_spells.find_by!(name: "Eldritch blast")
    first.update!(prepared: false)
    first.dup.update!(access_key: "later", roles: [ "always_prepared" ], spell_attack_bonus_override: 10)
    %w[moonbeam heat-metal flaming-sphere].each do |key|
      spell = Spell.find_by!(external_key: key)
      @brenna.character_spells.create!(name: spell.name, spell: spell, character_class: warlock,
        access_key: key, prepared: key != "flaming-sphere", cast_at_level: key == "moonbeam" ? 4 : nil)
    end
    rows = SheetAttacks.new(@brenna.reload).attacks.drop(2)

    assert_equal [ "Eldritch blast", "Chill touch", "Sacred flame", "Heat metal", "Moonbeam" ], rows.pluck(:name)

    assert_equal 10, rows.first[:attack_bonus]

    assert_equal [ "at 3rd", "at 4th" ], rows.last(2).pluck(:summary)

    assert_equal %w[3d8 4d10], rows.last(2).map { |row| row.dig(:damage, 0, :dice) }
  end

  test "spell cantrip tiers and independent blast invocations" do
    @brenna.character_features.where(name: [ "Agonizing blast", "Repelling blast" ]).destroy_all
    klass = @brenna.character_classes.first
    { 1 => "one beam", 5 => "two beams", 11 => "three beams", 17 => "four beams" }.each_with_index do |(level, beams), i|
      klass.update!(level: level)
      blast, chill = SheetAttacks.new(@brenna.reload).attacks.drop(2)

      assert_equal beams, blast[:summary]

      assert_equal "1d10", blast.dig(:damage, 0, :dice)

      assert_equal "#{i + 1}d8", chill.dig(:damage, 0, :dice)
    end
  end
end
