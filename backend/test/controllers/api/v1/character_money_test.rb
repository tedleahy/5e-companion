require "test_helper"
require "support/write_assertions"

class Api::V1::CharacterMoneyTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  JSON_HEADERS = HEADERS.merge("Content-Type" => "application/json").freeze

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
  end

  teardown { Current.reset }

  test "every shared example gets its status, version and whole sheet" do
    assert_write_examples write_examples("money")
  end

  test "requires bearer authentication" do
    post money_path(@brenna.id),
      params: { lock_version: @brenna.lock_version, kind: "gain", coin: "gold", amount: 5 }, as: :json

    assert_response :unauthorized

    assert_equal "unauthorized", response.parsed_body.dig("error", "code")

    assert_equal 112, @brenna.reload.gold_pieces
  end

  # The bodies are malformed too, so this also shows that the character is looked up first.
  test "missing, malformed and other users' characters have the same not_found response" do
    orik = Character.find_by!(name: "Orik Stonehand")

    [ 0, orik.id, "#{@brenna.id}oops" ].each do |id|
      [ { kind: "wrong" }.to_json, "{" ].each do |body|
        post money_path(id), params: body, headers: JSON_HEADERS

        assert_response :not_found

        assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
      end
    end
  end

  # Version 0 is stale after the touch, so bodies sending 0 show malformed input comes before stale_version.
  test "a malformed body is refused before the version is checked" do
    @brenna.touch
    saved = @brenna.reload.lock_version

    malformed = {
      "no version" => { kind: "gain", coin: "gold", amount: 5 },
      "a version that isn't a number" => { lock_version: "1", kind: "gain", coin: "gold", amount: 5 },
      "fields in the address but not in the body" => { lock_version: saved, amount: 5 },
      "unknown kind" => { lock_version: 0, kind: "set", coin: "gold", amount: 5 },
      "missing kind" => { lock_version: 0, coin: "gold", amount: 5 },
      "unknown coin" => { lock_version: 0, kind: "gain", coin: "gp", amount: 5 },
      "missing coin" => { lock_version: 0, kind: "gain", amount: 5 },
      "missing amount" => { lock_version: 0, kind: "gain", coin: "gold" },
      "zero amount" => { lock_version: 0, kind: "gain", coin: "gold", amount: 0 },
      "negative amount" => { lock_version: 0, kind: "spend", coin: "gold", amount: -1 },
      "amount over 999,999" => { lock_version: 0, kind: "gain", coin: "gold", amount: 1_000_000 },
      "fractional amount" => { lock_version: 0, kind: "gain", coin: "gold", amount: 1.5 },
      "string amount" => { lock_version: 0, kind: "gain", coin: "gold", amount: "5" },
      "JSON cut short" => "{",
    }

    malformed.each do |problem, body|
      body = body.to_json unless body.is_a?(String)
      post "#{money_path(@brenna.id)}?kind=gain&coin=gold&amount=5", params: body, headers: JSON_HEADERS

      assert_response :unprocessable_entity, problem

      assert_equal "invalid_input", response.parsed_body.dig("error", "code"), problem

      assert_match(/\A[A-Z].+\.\z/, response.parsed_body.dig("error", "message"), problem)
    end

    assert_equal [ 112, saved ], [ @brenna.reload.gold_pieces, @brenna.lock_version ]
  end

  test "a stale version is refused before checking the balance" do
    @brenna.touch

    post money_path(@brenna.id),
      params: { lock_version: 0, kind: "spend", coin: "gold", amount: 999 }, headers: HEADERS, as: :json

    assert_response :conflict

    assert_equal({ "error" => { "code" => "stale_version" } }, response.parsed_body)

    assert_equal 112, @brenna.reload.gold_pieces
  end

  test "spending the exact balance leaves zero, and spending from zero is refused" do
    other_coins_before = @brenna.values_at(:copper_pieces, :silver_pieces, :electrum_pieces, :platinum_pieces)

    post money_path(@brenna.id),
      params: { lock_version: @brenna.lock_version, kind: "spend", coin: "gold", amount: 112 },
      headers: HEADERS, as: :json

    assert_response :ok

    assert_equal 0, response.parsed_body.dig("money", "gold")

    assert_equal other_coins_before,
      @brenna.reload.values_at(:copper_pieces, :silver_pieces, :electrum_pieces, :platinum_pieces)

    version = @brenna.lock_version

    post money_path(@brenna.id),
      params: { lock_version: version, kind: "spend", coin: "gold", amount: 1 }, headers: HEADERS, as: :json

    assert_response :unprocessable_entity

    assert_equal({ "error" => { "code" => "invalid_input", "message" => "Only 0 gold to spend." } },
      response.parsed_body)

    assert_equal [ 0, version ], [ @brenna.reload.gold_pieces, @brenna.lock_version ]
  end

  test "gaining up to the 32-bit integer limit succeeds and past it is refused without changing the sheet" do
    @brenna.update!(gold_pieces: 2_146_483_648)
    version = @brenna.reload.lock_version

    post money_path(@brenna.id),
      params: { lock_version: version, kind: "gain", coin: "gold", amount: 999_999 }, headers: HEADERS, as: :json

    assert_response :ok

    assert_equal 2_147_483_647, response.parsed_body.dig("money", "gold")

    version = @brenna.reload.lock_version

    post money_path(@brenna.id),
      params: { lock_version: version, kind: "gain", coin: "gold", amount: 1 }, headers: HEADERS, as: :json

    assert_response :unprocessable_entity

    assert_equal "invalid_input", response.parsed_body.dig("error", "code")

    assert_match(/\A[A-Z].+\.\z/, response.parsed_body.dig("error", "message"))

    assert_equal [ 2_147_483_647, version ], [ @brenna.reload.gold_pieces, @brenna.lock_version ]
  end

  private

  def money_path(character_id)
    "/api/v1/characters/#{character_id}/money"
  end
end
