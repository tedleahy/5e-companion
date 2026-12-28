require "test_helper"
require "support/write_assertions"

class Api::V1::CharacterNotesTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  JSON_HEADERS = HEADERS.merge("Content-Type" => "application/json").freeze

  # An "é" as Windows-1252 saves it, which JSON doesn't allow.
  NOT_UTF8 = "{\"lock_version\":0,\"notes\":\"caf\xE9\"}".b.freeze

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @thorn = Character.find_by!(name: "Thorn Grimsby")
  end

  teardown { Current.reset }

  test "every shared example gets its status, version and whole sheet" do
    assert_write_examples write_examples("notes")
  end

  test "requires bearer authentication" do
    [ { lock_version: 0, notes: "Hello" }.to_json, "{", NOT_UTF8 ].each do |body|
      patch "/api/v1/characters/#{@thorn.id}/notes", params: body, headers: { "Content-Type" => "application/json" }

      assert_response :unauthorized

      assert_equal "unauthorized", response.parsed_body.dig("error", "code")
    end

    assert_nil @thorn.reload.notes
  end

  # The bodies are malformed too, so this also shows that the character is looked up first.
  test "missing, malformed and other users' characters have the same not_found response" do
    orik = Character.find_by!(name: "Orik Stonehand")

    [ 0, orik.id, "#{@thorn.id}oops" ].each do |id|
      [ { notes: 5 }.to_json, "{", NOT_UTF8 ].each do |body|
        patch "/api/v1/characters/#{id}/notes", params: body, headers: JSON_HEADERS

        assert_response :not_found

        assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
      end
    end
  end

  # Version 0 is stale by then, so the bodies that send it show that being malformed comes first.
  test "a malformed body is refused before the version is checked" do
    @thorn.update!(notes: "Ask Alarra about the bell")
    saved = @thorn.lock_version

    {
      "no version" => { notes: "New" },
      "a version that isn't a number" => { lock_version: "1", notes: "New" },
      "notes in the address but not in the body" => { lock_version: saved },
      "notes that aren't text" => { lock_version: 0, notes: [ "New" ] },
      "a character Postgres can't store" => { lock_version: 0, notes: "New\u0000" },
      "JSON cut short" => "{",
      "JSON that isn't UTF-8" => NOT_UTF8,
    }.each do |problem, body|
      body = body.to_json unless body.is_a?(String)
      patch "/api/v1/characters/#{@thorn.id}/notes?notes=Address", params: body, headers: JSON_HEADERS

      assert_response :unprocessable_entity, problem

      assert_equal "invalid_input", response.parsed_body.dig("error", "code"), problem

      assert_match(/\A[A-Z].+\.\z/, response.parsed_body.dig("error", "message"), problem)
    end

    assert_equal [ "Ask Alarra about the bell", saved ], @thorn.reload.values_at(:notes, :lock_version)
  end

  test "only an allowed origin can read the replies to a save and a stale save" do
    { "http://localhost:8081" => "http://localhost:8081", "https://example.com" => nil }.each do |origin, allowed|
      version = @thorn.reload.lock_version
      [ :ok, :conflict ].each do |status|
        patch "/api/v1/characters/#{@thorn.id}/notes", params: { lock_version: version, notes: "From #{origin}" },
          headers: { **HEADERS, "Origin" => origin }, as: :json

        assert_response status

        assert_equal [ allowed ], [ response.headers["Access-Control-Allow-Origin"] ], "#{status} for #{origin}"
      end
    end
  end
end
