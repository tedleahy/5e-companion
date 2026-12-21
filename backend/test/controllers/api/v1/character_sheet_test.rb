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
    capture_io { load Rails.root.join("db/seeds/character_list.rb") }
    orik = Character.find_by!(name: "Orik Stonehand")

    [ 0, orik.id ].each do |id|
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

  private

  def get_sheet(character)
    get "/api/v1/characters/#{character.id}", headers: HEADERS

    assert_response :ok

    response.parsed_body
  end
end
