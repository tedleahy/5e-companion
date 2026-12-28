require "test_helper"
require "support/write_assertions"

class Api::V1::CharacterNotesTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @thorn = Character.find_by!(name: "Thorn Grimsby")
  end

  teardown { Current.reset }

  test "every shared example gets its status, version and whole sheet" do
    assert_write_examples write_examples("notes")
  end

  test "requires bearer authentication" do
    patch "/api/v1/characters/#{@thorn.id}/notes", params: { lock_version: 0, notes: "Hello" }, as: :json

    assert_response :unauthorized

    assert_equal "unauthorized", response.parsed_body.dig("error", "code")

    assert_nil @thorn.reload.notes
  end

  # The body is malformed too, so this also shows that the character is looked up first.
  test "missing, malformed and other users' characters have the same not_found response" do
    orik = Character.find_by!(name: "Orik Stonehand")

    [ 0, orik.id, "#{@thorn.id}oops" ].each do |id|
      patch "/api/v1/characters/#{id}/notes", params: { notes: 5 }, headers: HEADERS, as: :json

      assert_response :not_found

      assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
    end
  end

  # Version 0 is stale by then, so the bodies that send it show that being malformed comes first.
  test "a malformed body is refused before the version is checked" do
    @thorn.update!(notes: "Ask Alarra about the bell")
    saved = @thorn.lock_version

    {
      "no version" => { notes: "New" },
      "a version that isn't a number" => { lock_version: "1", notes: "New" },
      "no notes" => { lock_version: 0 },
      "notes that aren't text" => { lock_version: 0, notes: [ "New" ] },
    }.each do |problem, body|
      patch "/api/v1/characters/#{@thorn.id}/notes", params: body, headers: HEADERS, as: :json

      assert_response :unprocessable_entity, problem

      assert_equal "invalid_input", response.parsed_body.dig("error", "code"), problem

      assert_match(/\A[A-Z].+\.\z/, response.parsed_body.dig("error", "message"), problem)
    end

    assert_equal [ "Ask Alarra about the bell", saved ], @thorn.reload.values_at(:notes, :lock_version)
  end
end
