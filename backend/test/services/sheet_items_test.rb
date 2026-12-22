require "test_helper"
require "support/sheet_normalizer"

class SheetItemsTest < ActiveSupport::TestCase
  include SheetNormalizer

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @alarra = Character.find_by!(name: "Alarra Vane")
    @thorn = Character.find_by!(name: "Thorn Grimsby")
    @vesper = Character.find_by!(name: "Vesper Quill")
  end

  test "items match all four golden fixtures in order after normalizing ids" do
    %w[brenna alarra thorn vesper].each do |name|
      sheet = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read)
      character = Character.find_by!(name: sheet.fetch("name"))
      actual = SheetItems.new(CharacterSheet.new(character)).items.map(&:deep_stringify_keys)

      assert_equal normalize_sheet("items" => sheet.fetch("items")),
        normalize_sheet("items" => actual), name

      ids = actual.pluck("id")

      assert_equal ids.size, ids.compact.uniq.size, name
    end
  end

  test "items follow player order, clear equipped_slot when unequipped and handle sparse sheets" do
    kethra = Character.find_by!(name: "Kethra Ironsong")

    assert_equal [], SheetItems.new(CharacterSheet.new(kethra)).items

    @thorn.character_items.find_by!(name: "Chain mail").update!(position: 10)
    @thorn.character_items.find_by!(name: "Smith's tools").update!(position: 0)
    @thorn.character_items.find_by!(name: "Handaxe").update!(equipped: false, equipped_slot: "belt")
    rows = SheetItems.new(CharacterSheet.new(@thorn.reload)).items

    assert_equal "Smith's tools", rows.first[:name]

    assert_equal "Chain mail", rows.last[:name]

    assert_nil rows.find { |row| row[:name] == "Handaxe" }[:equipped_slot]
  end

  test "containers flag non-empty items and SRD containers and count direct contents" do
    kethra = Character.find_by!(name: "Kethra Ironsong")
    pack = kethra.character_items.create!(
      name: "Backpack",
      equipment: Equipment.find_by!(external_key: "equipment/backpack"),
      position: 0
    )
    bag = kethra.character_items.create!(
      name: "Bag of holding",
      equipment: Equipment.find_by!(external_key: "magic-items/bag-of-holding"),
      position: 1
    )
    satchel = kethra.character_items.create!(name: "Satchel", position: 2)
    kethra.character_items.create!(name: "Chalk", container_item: satchel, position: 3)
    pouch = kethra.character_items.create!(
      name: "Pouch",
      equipment: Equipment.find_by!(external_key: "equipment/pouch"),
      container_item: satchel,
      position: 4
    )
    kethra.character_items.create!(name: "Garnet", container_item: pouch, position: 5)

    rows = SheetItems.new(CharacterSheet.new(kethra.reload)).items.index_by { |row| row[:name] }

    assert_equal [ true, "Empty" ], rows["Backpack"].values_at(:is_container, :summary)

    assert_equal [ true, "Empty" ], rows["Bag of holding"].values_at(:is_container, :summary)

    assert_equal [ true, "2 things inside" ], rows["Satchel"].values_at(:is_container, :summary)

    assert_equal [ true, "1 thing inside" ], rows["Pouch"].values_at(:is_container, :summary)

    assert_equal pack.id.to_s, rows["Backpack"][:id]

    assert_equal bag.id.to_s, rows["Bag of holding"][:id]

    assert_equal pouch.id.to_s, rows["Garnet"][:container_id]
  end

  test "armor and shield summaries format category, Dex bonus, max Dex, Strength minimum and shield bonus" do
    kethra = Character.find_by!(name: "Kethra Ironsong")
    armor_table = {
      "equipment/leather-armor" => "Light armor, AC 11 + Dex",
      "equipment/scale-mail" => "Medium armor, AC 14 + Dex (max 2)",
      "equipment/ring-mail" => "Heavy armor, AC 14",
      "equipment/plate-armor" => "Heavy armor, AC 18, Strength 15",
      "equipment/shield" => "+2 AC",
    }
    armor_table.each_with_index do |(key, expected), index|
      item = Equipment.find_by!(external_key: key)
      kethra.character_items.create!(name: item.name, equipment: item, position: index)
    end

    summaries = SheetItems.new(CharacterSheet.new(kethra.reload)).items.pluck(:summary)

    assert_equal armor_table.values, summaries
  end

  test "weapon summaries format damage, properties, ranges, versatile dice and damage-free weapons" do
    kethra = Character.find_by!(name: "Kethra Ironsong")
    weapon_table = {
      "equipment/mace" => "1d6 bludgeoning",
      "equipment/dagger" => "1d4 piercing, finesse, light, thrown 20/60 ft",
      "equipment/warhammer" => "1d8 bludgeoning, versatile 1d10",
      "equipment/crossbow-light" => "1d8 piercing, ammunition 80/320 ft, loading, two-handed",
      "equipment/sling" => "1d4 bludgeoning, ammunition 30/120 ft",
      "equipment/lance" => "1d12 piercing, reach, special",
      "equipment/net" => "Thrown 5/15 ft, special",
    }
    weapon_table.each_with_index do |(key, expected), index|
      item = Equipment.find_by!(external_key: key)
      kethra.character_items.create!(name: item.name, equipment: item, position: index)
    end

    summaries = SheetItems.new(CharacterSheet.new(kethra.reload)).items.pluck(:summary)

    assert_equal weapon_table.values, summaries
  end

  test "a homebrew ranged weapon without ammunition or thrown still shows its range" do
    kethra = Character.find_by!(name: "Kethra Ironsong")
    launcher = Equipment.create!(
      content_source: kethra.user.homebrew_source,
      external_key: "force-launcher",
      name: "Force launcher",
      data: {
        weapon_range: "Ranged",
        damage: { damage_dice: "1d8", damage_type: { external_key: "force" } },
        range: { normal: 30, long: 90 },
        properties: [],
      }
    )
    kethra.character_items.create!(name: "Force launcher", equipment: launcher, position: 0)

    assert_equal "1d8 force, 30/90 ft", summary_for(kethra.reload, "Force launcher")
  end

  test "Ring of spell storing reports rarity and linked resource levels" do
    ring_resource = @brenna.character_resources.find_by!(key: "ring_of_spell_storing")

    assert_equal "Rare. 3 of 5 levels stored.", summary_for(@brenna, "Ring of spell storing")

    ring_resource.update!(maximum_override: nil, current: 2)

    assert_equal "Rare. 2 levels stored.", summary_for(@brenna.reload, "Ring of spell storing")

    ring_resource.update!(current: 1)

    assert_equal "Rare. 1 level stored.", summary_for(@brenna.reload, "Ring of spell storing")

    ring_resource.destroy!

    assert_equal "Rare", summary_for(@brenna.reload, "Ring of spell storing")
  end

  test "other items fall back from catalog summary to notes to grant origin to nil" do
    kethra = Character.find_by!(name: "Kethra Ironsong")
    source_key = SrdImporter::SOURCE_KEY
    kethra.character_items.create!(
      name: "Potion",
      equipment: Equipment.find_by!(external_key: "magic-items/potion-of-healing-common"),
      notes: "Backup healing",
      position: 0
    )
    kethra.character_items.create!(name: "Diamond", notes: "Material for Revivify", position: 1)
    kethra.character_items.create!(
      name: "Prayer book",
      position: 2,
      origins: [ {
        kind: "background", grant_key: "bg:acolyte:book", contribution: { quantity: 1 },
        source: { content_type: "background", source_key: source_key, external_key: "acolyte", name: "Acolyte" },
      } ]
    )
    kethra.character_items.create!(
      name: "Signet",
      position: 3,
      origins: [ {
        kind: "class", grant_key: "class:fighter:signet", contribution: { quantity: 1 },
        source: { content_type: "class", source_key: source_key, external_key: "fighter", name: "Fighter" },
      } ]
    )
    kethra.character_items.create!(
      name: "Token",
      position: 4,
      origins: [ {
        kind: "feat", grant_key: "feat:mi:token", contribution: { quantity: 1 },
        source: { content_type: "feat", source_key: source_key, external_key: "magic-initiate", name: "Magic initiate" },
      } ]
    )
    kethra.character_items.create!(
      name: "Pebble",
      position: 5,
      origins: [ { kind: "manual", grant_key: "manual:pebble" } ]
    )
    kethra.character_items.create!(name: "Scrap", position: 6)

    expected_summaries = [
      "Action, heals 2d4+2",
      "Material for Revivify",
      "From the Acolyte background",
      "From Fighter",
      "From the Magic initiate feat",
      nil,
      nil,
    ]

    assert_equal expected_summaries, SheetItems.new(CharacterSheet.new(kethra.reload)).items.pluck(:summary)
  end

  private

  def summary_for(character, name)
    SheetItems.new(CharacterSheet.new(character)).items.find { |item| item[:name] == name }.fetch(:summary)
  end
end
