require "test_helper"
require "support/sheet_normalizer"

class Api::V1::CharacterSheetTest < ActionDispatch::IntegrationTest
  include SheetNormalizer

  HEADERS = { "Authorization" => "Bearer dev-character-list-token" }.freeze

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @kethra = Character.find_by!(name: "Kethra Ironsong")
  end

  teardown { Current.reset }

  test "requires bearer authentication" do
    get "/api/v1/characters/#{@kethra.id}"

    assert_response :unauthorized

    assert_equal "Bearer", response.headers["WWW-Authenticate"]
  end

  test "missing and other users' characters have the same not_found response" do
    orik = Character.find_by!(name: "Orik Stonehand")

    [ 0, orik.id, "#{@kethra.id}oops" ].each do |id|
      get "/api/v1/characters/#{id}", headers: HEADERS

      assert_response :not_found

      assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
    end
  end

  test "each full seeded sheet matches the shared fixture including order and references" do
    %w[brenna alarra thorn vesper].each do |name|
      fixture = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read)
      character = Character.find_by!(name: fixture.fetch("name"))
      sheet = get_sheet(character)

      assert_equal character.id.to_s, sheet.fetch("id")

      expected = normalize_sheet(fixture)
      actual = normalize_sheet(sheet)

      assert_equal expected.keys, actual.keys, name

      # Section by section, so a failure shows only the part that differs. Each list's placeholders
      # also catch a missing, numeric or repeated id within it.
      expected.each_key { |key| assert_equal expected.slice(key), actual.slice(key), name }

      # Feature children are a list of their own, so check that no id repeats across the nesting.
      feature_ids = sheet.fetch("feature_groups").flat_map do |group|
        group.fetch("features").flat_map { |feature| [ feature.fetch("id"), *feature.fetch("children").pluck("id") ] }
      end

      assert_equal feature_ids.uniq, feature_ids, name
    end
  end

  test "zero maximums hide trackers and their counts without changing saved uses" do
    brenna = Character.find_by!(name: "Brenna Duskhollow")
    pact = brenna.character_resources.find_by!(key: "pact_magic")
    pact.update!(current: 5, maximum_override: 0)
    brenna.character_resources.find_by!(key: "ring_of_spell_storing").update!(maximum_override: 0)
    brenna.character_resources.find_by!(key: "magic_initiate").update!(current: 0, maximum_override: 0)
    sheet = get_sheet(brenna)
    actions = sheet.fetch("actions").index_by { |row| row.fetch("name") }

    assert_equal [ "Dark One's own luck", "Hit dice" ], sheet.fetch("resources").pluck("name")

    assert_empty sheet.fetch("spellcasting").flat_map { |card| card.fetch("resource_ids") }

    spells = sheet.fetch("spells").index_by { |spell| spell.fetch("name") }
    assert_not spells.key?("Cure wounds")

    # The feat's cantrip costs no uses.
    assert spells.key?("Sacred flame")

    assert_not actions.key?("Cure wounds")

    assert_equal "Seven known, zero slots left", actions.fetch("Cast a spell").fetch("summary")

    ring = sheet.fetch("items").find { |item| item.fetch("name") == "Ring of spell storing" }
    assert_equal "Rare", ring.fetch("summary")

    assert_equal 5, pact.reload.current
  end

  test "Kethra keeps saved scores and progress with unknown speed and no warnings" do
    sheet = get_sheet(@kethra)

    assert_equal [ 16, 12, 14, 8, 10, 14 ], sheet.fetch("abilities").pluck("score")

    assert_equal({ "value" => nil, "calculated" => nil, "override" => nil }, sheet.fetch("speed"))

    assert_equal({ "value" => 18, "calculated" => 11, "override" => 18 }, sheet.fetch("armor_class"))

    assert_equal [ "Lay on hands", 15, 15 ], sheet.fetch("resources").sole.values_at("name", "current", "maximum")

    assert_equal({
      "id" => @kethra.character_draft.id.to_s,
      "to_level" => 4,
      "completed_choices" => 3,
      "total_choices" => 5,
    }, sheet.fetch("level_up_draft"))

    %w[spells spellcasting items warnings].each do |key|
      assert_equal [], sheet.fetch(key), key
    end
  end

  test "Mudge has one mark per condition and a separate exhaustion level" do
    mudge = Character.find_by!(name: "Mudge Tealeaf")
    seeded = mudge.character_effects.sole
    venom = mudge.character_effects.create!(effect_key: "venom", name: "Venom", condition: seeded.condition)
    exhaustion = Condition.find_by!(external_key: "exhaustion")
    mudge.character_effects.create!(effect_key: "tired", name: "Exhaustion", condition: exhaustion, state: { level: 2 })
    sheet = get_sheet(mudge)
    by_hand = { "source" => "player", "source_name" => nil, "ends" => { "kind" => "by_hand", "rounds" => nil } }
    expected = {
      "key" => "poisoned",
      "name" => "Poisoned",
      "instances" => 2,
      "effects" => [ { "id" => seeded.id.to_s, **by_hand }, { "id" => venom.id.to_s, **by_hand } ],
    }

    assert_equal [ expected ], sheet.fetch("conditions")

    assert_equal 2, sheet.fetch("exhaustion_level")
  end

  private

  def get_sheet(character)
    get "/api/v1/characters/#{character.id}", headers: HEADERS

    assert_response :ok

    response.parsed_body
  end
end
