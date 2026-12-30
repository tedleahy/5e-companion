require "test_helper"
require "support/write_assertions"

class Api::V1::CharacterHitPointsTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @hex = @brenna.character_effects.sole
  end

  teardown { Current.reset }

  test "every shared example gets its status, version and whole sheet" do
    assert_write_examples write_examples("hit-points")
  end

  test "damage takes temporary hit points before current ones" do
    {
      3 => { "current" => 31, "maximum" => 44, "temporary" => 2 },
      5 => { "current" => 31, "maximum" => 44, "temporary" => 0 },
      6 => { "current" => 30, "maximum" => 44, "temporary" => 0 },
      36 => { "current" => 0, "maximum" => 44, "temporary" => 0 },
    }.each do |amount, expected|
      @brenna.reload.update!(current_hit_points: 31, temporary_hit_points: 5)

      assert_equal expected, change("damage", amount).fetch("hit_points"), "#{amount} damage"
    end
  end

  test "reaching 0 adds one automatic Unconscious and ends the spell with what it caused" do
    # Shares the SRD's key and has a lower id, so a lookup by key alone would find it first.
    Condition.create!(id: 0, content_source: @brenna.user.homebrew_source, external_key: "unconscious", name: "Unconscious")
    add_effect("Hexed", expiry_triggers: %w[concentration_end], source_instance_key: @hex.source_instance_key)

    sheet = assert_versions_added(1) { change("damage", 40) }

    assert_equal [ [ "unconscious", %w[zero_hit_points] ] ], condition_sources(sheet)

    assert_equal "Unconscious", @brenna.character_effects.sole.name
  end

  test "damage at 0 takes only temporary hit points and records no death save" do
    change("damage", 40)
    change("set_temporary", 3)

    sheet = assert_versions_added(1) { change("damage", 2) }

    assert_equal({ "current" => 0, "maximum" => 44, "temporary" => 1 }, sheet.fetch("hit_points"))

    # The last temporary point goes first, and then there's nothing left to change.
    change("damage", 50)
    sheet = assert_versions_added(0) { change("damage", 50) }

    assert_equal({ "successes" => 0, "failures" => 0 }, sheet.fetch("death_saves"))

    assert_equal [ [ "unconscious", %w[zero_hit_points] ] ], condition_sources(sheet)
  end

  test "only healing above 0 wakes the character and clears the save counts" do
    change("damage", 40)
    kept = [
      add_effect("Unconscious", condition: Condition.find_by!(external_key: "unconscious")),
      add_effect("Poisoned", source_kind: "external", expiry_triggers: %w[short_rest long_rest]),
    ]
    add_effect("Bleeding", source_kind: "external", expiry_triggers: %w[hit_points_regained])
    @brenna.reload.update!(death_save_successes: 1, death_save_failures: 2)

    sheet = change("set_temporary", 5)

    assert_equal({ "successes" => 1, "failures" => 2 }, sheet.fetch("death_saves"))

    assert_equal [ [ "unconscious", %w[zero_hit_points player] ] ], condition_sources(sheet)

    sheet = assert_versions_added(1) { change("heal", 1) }

    assert_equal({ "current" => 1, "maximum" => 44, "temporary" => 5 }, sheet.fetch("hit_points"))

    assert_equal({ "successes" => 0, "failures" => 0 }, sheet.fetch("death_saves"))

    assert_equal [ [ "unconscious", %w[player] ] ], condition_sources(sheet)

    assert_equal kept, @brenna.character_effects.order(:id)
  end

  # Brenna's 5 temporary hit points would absorb all of the damage.
  test "unknown hit points refuse damage and healing but not temporary hit points" do
    @brenna.update!(current_hit_points: nil)

    { "damage" => "Damage", "heal" => "Healing" }.each do |kind, action|
      message = "#{action} needs current hit points, and this character's aren't recorded."
      error = assert_versions_added(0) { change(kind, 1, :unprocessable_content) }.fetch("error")

      assert_equal({ "code" => "invalid_input", "message" => message }, error)
    end

    @brenna.reload.update!(maximum_hit_points: nil)

    assert_equal({ "current" => nil, "maximum" => nil, "temporary" => 999_999 },
      change("set_temporary", 999_999).fetch("hit_points"))
  end

  # The second request has nothing right about it, which shows that the token is checked first.
  test "requires bearer authentication" do
    valid = { lock_version: @brenna.lock_version, kind: "damage", amount: 7 }.to_json
    { @brenna.id => valid, 0 => "{" }.each do |id, body|
      send_change(body, id: id, token: nil)

      assert_response :unauthorized

      assert_equal "unauthorized", response.parsed_body.dig("error", "code")
    end

    assert_equal 31, @brenna.reload.current_hit_points
  end

  # The bodies are malformed too, so this also shows that the character is looked up first.
  test "missing, malformed and other users' characters have the same not_found response" do
    [ 0, Character.find_by!(name: "Orik Stonehand").id, "#{@brenna.id}oops" ].each do |id|
      send_change("{", id: id)

      assert_response :not_found

      assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
    end
  end

  # Version 0 is stale after the touch, so bodies sending 0 show malformed input comes before stale_version.
  test "a malformed body is refused before the version is checked" do
    @brenna.touch
    version = @brenna.reload.lock_version

    {
      "no version" => { kind: "damage", amount: 5 },
      "kind in the address but not in the body" => { lock_version: version, amount: 5 },
      "unknown kind" => { lock_version: 0, kind: "destroy", amount: 5 },
      "missing amount" => { lock_version: 0, kind: "damage" },
      "damage of 0" => { lock_version: 0, kind: "damage", amount: 0 },
      "healing of 0" => { lock_version: 0, kind: "heal", amount: 0 },
      "negative temporary hit points" => { lock_version: 0, kind: "set_temporary", amount: -1 },
      "amount over 999,999" => { lock_version: 0, kind: "set_temporary", amount: 1_000_000 },
      "fractional amount" => { lock_version: 0, kind: "damage", amount: 1.5 },
      "string amount" => { lock_version: 0, kind: "damage", amount: "5" },
      "JSON cut short" => "{",
    }.each do |problem, body|
      send_change(body.is_a?(String) ? body : body.to_json, query: "?kind=damage")

      assert_response :unprocessable_content, problem

      assert_equal "invalid_input", response.parsed_body.dig("error", "code"), problem
    end

    assert_equal [ 31, 5, version ],
      @brenna.reload.values_at(:current_hit_points, :temporary_hit_points, :lock_version)
  end

  test "a stale version is refused before a missing value, and changes nothing" do
    @brenna.update!(current_hit_points: nil)

    send_change({ lock_version: 0, kind: "damage", amount: 7 }.to_json)

    assert_response :conflict

    assert_equal({ "error" => { "code" => "stale_version" } }, response.parsed_body)

    assert_equal 5, @brenna.reload.temporary_hit_points
  end

  private

  # Sends a well-formed change with the version the database has now.
  #
  # @return [Hash] - The reply.
  def change(kind, amount, status = :ok)
    send_change({ lock_version: @brenna.reload.lock_version, kind: kind, amount: amount }.to_json)

    assert_response status

    response.parsed_body
  end

  def send_change(body, id: @brenna.id, query: "", token: HEADERS)
    post "/api/v1/characters/#{id}/hit_points#{query}", params: body,
      headers: { "Content-Type" => "application/json", **token.to_h }
  end

  def add_effect(name, **attributes)
    CharacterEffect.create!(character: @brenna, effect_key: SecureRandom.uuid, name: name, **attributes)
  end

  # Each condition's key with where each of its effects came from.
  def condition_sources(sheet)
    sheet.fetch("conditions").map { |condition| [ condition["key"], condition["effects"].pluck("source") ] }
  end

  # @return [Object] - What the block returns.
  def assert_versions_added(count)
    before = @brenna.reload.lock_version
    result = yield

    assert_equal before + count, @brenna.reload.lock_version

    result
  end
end
