require "test_helper"
require "support/sheet_normalizer"

class Api::V1::CharacterSheetTest < ActionDispatch::IntegrationTest
  include SheetNormalizer

  HEADERS = { "Authorization" => "Bearer dev-character-list-token" }.freeze

  teardown { Current.reset }

  test "requires bearer authentication" do
    get "/api/v1/characters/#{characters(:one).id}"

    assert_response :unauthorized

    assert_equal "Bearer", response.headers["WWW-Authenticate"]
  end

  test "missing and other users' characters have the same not_found response" do
    capture_io { load Rails.root.join("db/seeds.rb") }
    orik = Character.find_by!(name: "Orik Stonehand")
    kethra = Character.find_by!(name: "Kethra Ironsong")

    [ 0, orik.id, "#{kethra.id}oops" ].each do |id|
      get "/api/v1/characters/#{id}", headers: HEADERS

      assert_response :not_found

      assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
    end
  end

  test "each full seeded sheet matches the shared fixture including order and references" do
    capture_io { load Rails.root.join("db/seeds.rb") }

    %w[brenna alarra thorn vesper].each do |name|
      fixture = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read)
      character = Character.find_by!(name: fixture.fetch("name"))
      sheet = get_sheet(character)

      assert_equal character.id.to_s, sheet.fetch("id")

      assert_equal normalize_sheet(fixture), normalize_sheet(sheet), name
    end
  end

  test "Kethra keeps saved scores and progress with unknown speed and no warnings" do
    capture_io { load Rails.root.join("db/seeds.rb") }
    kethra = Character.find_by!(name: "Kethra Ironsong")
    sheet = get_sheet(kethra)

    assert_equal [ 16, 12, 14, 8, 10, 14 ], sheet.fetch("abilities").pluck("score")

    assert_equal({ "value" => nil, "calculated" => nil, "override" => nil }, sheet.fetch("speed"))

    assert_equal({ "value" => 18, "calculated" => 11, "override" => 18 }, sheet.fetch("armor_class"))

    assert_equal [ "Lay on hands", 15, 15 ], sheet.fetch("resources").sole.values_at("name", "current", "maximum")

    assert_equal({
      "id" => kethra.character_draft.id.to_s,
      "to_level" => 4,
      "completed_choices" => 3,
      "total_choices" => 5,
    }, sheet.fetch("level_up_draft"))

    %w[spells spellcasting items warnings].each do |key|
      assert_equal [], sheet.fetch(key), key
    end
  end

  test "Mudge has one mark per condition and a separate exhaustion level" do
    capture_io { load Rails.root.join("db/seeds.rb") }
    mudge = Character.find_by!(name: "Mudge Tealeaf")
    mudge.character_effects.create!(effect_key: "second", name: "poisoned")
    mudge.character_effects.create!(effect_key: "tired", name: "Exhaustion", state: { level: 2 })
    sheet = get_sheet(mudge)

    assert_equal [ { "key" => "poisoned", "name" => "Poisoned", "instances" => 2 } ], sheet.fetch("conditions")

    assert_equal 2, sheet.fetch("exhaustion_level")
  end

  private

  def get_sheet(character)
    get "/api/v1/characters/#{character.id}", headers: HEADERS

    assert_response :ok

    response.parsed_body
  end
end
