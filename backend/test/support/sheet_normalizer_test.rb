require "test_helper"
require_relative "sheet_normalizer"

class SheetNormalizerTest < ActiveSupport::TestCase
  include SheetNormalizer

  FIXTURES = Rails.root.join("../contracts/character-sheet").glob("*.json")

  # The same small sheet twice: with a fixture's readable ids, and as Rails would send it. Rails
  # numbers each table from 1, so its class, items and resources share ids, and its keys are in
  # another order.
  READABLE = {
    "id" => "brenna",
    "lock_version" => 0,
    "classes" => [ { "id" => "brenna-warlock", "name" => "Warlock" } ],
    "resources" => [
      { "id" => "brenna-res-pact", "name" => "Pact magic" },
      { "id" => "brenna-res-ring", "name" => "Ring of spell storing" },
    ],
    "spellcasting" => [ { "id" => "brenna-cast-warlock", "resource_ids" => [ "brenna-res-pact" ] } ],
    "spells" => [
      { "name" => "Hex", "paths" => [
        { "id" => "brenna-sp-hex", "casting_source_id" => "brenna-cast-warlock", "uses_resource_id" => nil },
      ], },
      { "name" => "Cure wounds", "paths" => [
        { "id" => "brenna-sp-cure", "casting_source_id" => nil, "uses_resource_id" => "brenna-res-ring" },
      ], },
    ],
    "items" => [
      { "id" => "brenna-item-backpack", "container_id" => nil },
      { "id" => "brenna-item-rope", "container_id" => "brenna-item-backpack" },
    ],
    "concentration" => { "effect_id" => "brenna-effect-hex", "spell_path_id" => "brenna-sp-hex" },
    "conditions" => [
      { "key" => "poisoned", "effects" => [ { "id" => "brenna-effect-poisoned" } ] },
      { "key" => "brenna-condition-oath", "effects" => [ { "id" => "brenna-effect-oath" } ] },
    ],
  }.freeze

  FROM_RAILS = {
    "conditions" => [
      { "effects" => [ { "id" => "2" } ], "key" => "poisoned" },
      { "effects" => [ { "id" => "3" } ], "key" => "8a1f7c1e-5d55-4f0a-9f0e-0c2b8f1f3a77" },
    ],
    "concentration" => { "spell_path_id" => "1", "effect_id" => "1" },
    "items" => [
      { "container_id" => nil, "id" => "1" },
      { "container_id" => "1", "id" => "2" },
    ],
    "spells" => [
      { "paths" => [ { "uses_resource_id" => nil, "casting_source_id" => "1", "id" => "1" } ], "name" => "Hex" },
      { "paths" => [ { "uses_resource_id" => "2", "casting_source_id" => nil, "id" => "2" } ], "name" => "Cure wounds" },
    ],
    "spellcasting" => [ { "resource_ids" => [ "1" ], "id" => "1" } ],
    "resources" => [
      { "name" => "Pact magic", "id" => "1" },
      { "name" => "Ring of spell storing", "id" => "2" },
    ],
    "classes" => [ { "name" => "Warlock", "id" => "1" } ],
    "lock_version" => 12,
    "id" => "1",
  }.freeze

  test "a sheet with Rails' ids equals the same sheet with readable ids" do
    assert_equal normalize_sheet(READABLE), normalize_sheet(FROM_RAILS)
  end

  test "a reference to the wrong row makes the sheets differ" do
    {
      "a container" => ->(sheet) { sheet["items"][1]["container_id"] = "2" },
      "a casting card's resource" => ->(sheet) { sheet["spellcasting"][0]["resource_ids"] = [ "2" ] },
      "a path's resource" => ->(sheet) { sheet["spells"][1]["paths"][0]["uses_resource_id"] = "1" },
      "a path's casting card" => ->(sheet) { sheet["spells"][0]["paths"][0]["casting_source_id"] = "2" },
      "a condition sharing the concentration effect" => ->(sheet) { sheet["conditions"][0]["effects"][0]["id"] = "1" },
      "the concentration spell" => ->(sheet) { sheet["concentration"]["spell_path_id"] = "2" },
    }.each do |reference, change|
      assert_differs reference, &change
    end
  end

  test "everything but ids and the lock version has to match exactly" do
    assert_differs("a name") { |sheet| sheet["classes"][0]["name"] = "Wizard" }

    assert_differs("a standard condition") { |sheet| sheet["conditions"][0]["key"] = "prone" }

    assert_differs("list order") { |sheet| sheet["spells"].reverse! }

    assert_differs("an id sent as a number") { |sheet| sheet["classes"][0]["id"] = 1 }

    assert_differs("a missing reference") { |sheet| sheet["items"][1]["container_id"] = nil }

    [ -1, "0", "any version", nil ].each do |version|
      assert_differs("lock version #{version.inspect}") { |sheet| sheet["lock_version"] = version }
    end
  end

  test "leaves no readable id in any fixture" do
    assert_equal %w[alarra brenna thorn vesper], FIXTURES.map { |file| file.basename(".json").to_s }.sort

    FIXTURES.each do |file|
      name = file.basename(".json").to_s
      normalized = normalize_sheet(JSON.parse(file.read))

      assert_no_match(/"#{name}["-]/, normalized.to_json)
    end
  end

  private

  # @param change [String] - What the block changes, for the failure message.
  # @yieldparam sheet [Hash] - A copy of the sheet Rails would send, to change in place.
  def assert_differs(change)
    sheet = FROM_RAILS.deep_dup
    yield sheet
    assert_not_equal normalize_sheet(READABLE), normalize_sheet(sheet), change
  end
end
