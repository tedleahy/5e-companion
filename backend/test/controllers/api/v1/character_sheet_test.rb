require "test_helper"

class Api::V1::CharacterSheetTest < ActionDispatch::IntegrationTest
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
      get "/api/v1/characters/#{id}", headers: { "Authorization" => "Bearer dev-character-list-token" }

      assert_response :not_found

      assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
    end
  end
end
