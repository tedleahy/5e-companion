require "test_helper"
require "support/write_assertions"

class Api::V1::CharacterStatusTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  JSON_HEADERS = HEADERS.merge("Content-Type" => "application/json").freeze
  BY_HAND = { kind: "by_hand", rounds: nil }.freeze
  ENDED = "That condition has already ended.".freeze

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @hex = @brenna.character_effects.sole
  end

  teardown { Current.reset }

  test "every shared example gets its status, version and whole sheet" do
    assert_write_examples write_examples("status")
  end

  test "requires bearer authentication" do
    patch status_path(@brenna.id), params: { lock_version: 0, kind: "set_inspiration", inspiration: false }, as: :json

    assert_response :unauthorized

    assert_equal "unauthorized", response.parsed_body.dig("error", "code")

    assert @brenna.reload.inspiration
  end

  # The bodies are malformed too, so this also shows that the character is looked up first.
  test "missing, malformed and other users' characters have the same not_found response" do
    orik = Character.find_by!(name: "Orik Stonehand")

    [ 0, orik.id, "#{@brenna.id}oops" ].each do |id|
      [ { kind: "wrong" }.to_json, "{" ].each do |body|
        patch status_path(id), params: body, headers: JSON_HEADERS

        assert_response :not_found

        assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
      end
    end
  end

  # Version 0 is stale after the touch, so bodies sending 0 show malformed input comes before stale_version.
  test "a malformed body is refused before the version is checked" do
    @brenna.touch
    before = get_sheet(@brenna)
    homebrew = Condition.create!(content_source: @brenna.user.homebrew_source, external_key: "ash-lung", name: "Ash lung")
    ends = {
      "no end choice" => nil,
      "an end choice that isn't an object" => "by_hand",
      "an unknown end choice" => { kind: "automatic", rounds: nil },
      "no round count" => { kind: "rounds", rounds: nil },
      # The contract sends null here, so leaving it out is a missing field.
      "rounds left out" => { kind: "long_rest" },
      "no rounds left" => { kind: "rounds", rounds: 0 },
      "part of a round" => { kind: "rounds", rounds: 1.5 },
      "more rounds than the column holds" => { kind: "rounds", rounds: 2_147_483_648 },
      "rounds on another end choice" => { kind: "long_rest", rounds: 2 },
    }
    malformed = {
      "no version" => { kind: "set_inspiration", inspiration: false },
      "fields in the address but not in the body" => { lock_version: before["lock_version"] },
      "unknown kind" => { lock_version: 0, kind: "update" },
      "inspiration that isn't true or false" => { lock_version: 0, kind: "set_inspiration", inspiration: "false" },
      "level below 0" => { lock_version: 0, kind: "set_exhaustion", level: -1 },
      "level above 6" => { lock_version: 0, kind: "set_exhaustion", level: 7 },
      "level that isn't a whole number" => { lock_version: 0, kind: "set_exhaustion", level: "2" },
      "no condition key" => { lock_version: 0, kind: "add_condition", ends: BY_HAND },
      "unknown condition" => { lock_version: 0, kind: "add_condition", key: "slowed", ends: BY_HAND },
      "a condition's name for its key" => { lock_version: 0, kind: "add_condition", key: "Poisoned", ends: BY_HAND },
      "homebrew condition" => { lock_version: 0, kind: "add_condition", key: homebrew.external_key, ends: BY_HAND },
      "exhaustion as a condition" => { lock_version: 0, kind: "add_condition", key: "exhaustion", ends: BY_HAND },
      "no custom name" => { lock_version: 0, kind: "add_custom_condition", ends: BY_HAND },
      "blank custom name" => { lock_version: 0, kind: "add_custom_condition", name: " \n", ends: BY_HAND },
      "a custom name Postgres can't store" => { lock_version: 0, kind: "add_custom_condition", name: "Slow\u0000", ends: BY_HAND },
      "no effect" => { lock_version: 0, kind: "end_concentration" },
      "an effect id that isn't text" => { lock_version: 0, kind: "remove_condition", effect_id: @hex.id },
      "JSON cut short" => "{",
      **ends.transform_values { |choice| { lock_version: 0, kind: "add_condition", key: "prone", ends: choice } },
      "a changed end with no rounds left" =>
        { lock_version: 0, kind: "set_condition_end", effect_id: @hex.id.to_s, ends: ends["no rounds left"] },
    }

    malformed.each do |problem, body|
      body = body.to_json unless body.is_a?(String)
      patch "#{status_path(@brenna.id)}?kind=set_inspiration&inspiration=false", params: body, headers: JSON_HEADERS

      assert_response :unprocessable_entity, problem

      assert_equal "invalid_input", response.parsed_body.dig("error", "code"), problem
    end

    assert_equal before, get_sheet(@brenna)
  end

  test "a custom name that can't be saved says what to fix" do
    {
      " " => "Give the condition a name.",
      "Slow\u0000" => "Paste that as plain text, because it has a hidden character that can't be saved.",
    }.each do |name, message|
      assert_refused message, kind: "add_custom_condition", name: name, ends: BY_HAND
    end
  end

  test "a stale version is refused before looking for the effect" do
    @brenna.touch

    change kind: "remove_condition", effect_id: "0", lock_version: 0

    assert_response :conflict

    assert_equal({ "error" => { "code" => "stale_version" } }, response.parsed_body)
  end

  test "exhaustion changes level in place, reaches 6 and goes at 0, and nothing else changes" do
    before = get_sheet(@brenna)
    # Repeating a level adds no version.
    [ [ 1, 1 ], [ 6, 1 ], [ 6, 0 ], [ 3, 1 ], [ 0, 1 ], [ 0, 0 ] ].each do |level, versions|
      assert_versions_added(versions) { change(kind: "set_exhaustion", level: level) }

      assert_equal before.merge("exhaustion_level" => level, "lock_version" => @brenna.lock_version), response.parsed_body

      assert_equal level.zero? ? [] : [ { "level" => level } ], effects.without(@hex).map(&:state)
    end
  end

  test "inspiration is spent and granted, and setting it to what it is adds no version" do
    [ [ true, 0 ], [ false, 1 ], [ false, 0 ], [ true, 1 ] ].each do |inspiration, versions|
      assert_versions_added(versions) { change(kind: "set_inspiration", inspiration: inspiration) }

      assert_equal inspiration, get_sheet(@brenna)["inspiration"]
    end
  end

  test "all 14 conditions can be added, each as an effect of its own" do
    CONDITIONS.pluck("key").each { |key| change(kind: "add_condition", key: key, ends: BY_HAND) }
    sheet = change(kind: "add_condition", key: "prone", ends: BY_HAND)

    assert_equal CONDITIONS.map { |row| [ row["key"], row["name"], row["key"] == "prone" ? 2 : 1 ] },
      sheet["conditions"].map { |row| row.values_at("key", "name", "instances") }
  end

  test "a custom name is tidied, and a standard one stays custom" do
    sheet = change(kind: "add_custom_condition", name: "  Poisoned \n badly ", ends: BY_HAND)

    assert_equal "Poisoned badly", sheet["conditions"].sole["name"]

    change(kind: "add_custom_condition", name: "Poisoned", ends: BY_HAND)

    assert_equal [ nil, nil ], effects.last(2).map(&:condition)
  end

  test "changing the end replaces the old choice, for the effect named alone" do
    other = add("Venom", condition: condition("poisoned"), expiry_triggers: %w[long_rest])
    poisoned = add("Poisoned", condition: condition("poisoned"))
    stored = {
      "rounds" => [ [], 3, "end_of_target_turn" ],
      "any_rest" => [ %w[long_rest short_rest], nil, nil ],
      "long_rest" => [ %w[long_rest], nil, nil ],
      "by_hand" => [ [], nil, nil ],
    }

    # Backwards too, so each choice replaces more than one other.
    [ *stored.keys, *stored.keys.reverse ].each do |kind|
      ends = { "kind" => kind, "rounds" => (3 if kind == "rounds") }
      sheet = change(kind: "set_condition_end", effect_id: poisoned.id.to_s, ends: ends)

      assert_equal [ { "kind" => "long_rest", "rounds" => nil }, ends ], sheet["conditions"].sole["effects"].pluck("ends")

      assert_equal stored[kind], poisoned.reload.values_at(:expiry_triggers, :remaining_rounds, :rounds_tick_on)
    end

    assert_equal [ @hex, other, poisoned ], effects
  end

  test "counting down takes a round at a time and removes the condition on the last" do
    change(kind: "add_custom_condition", name: "Slowed", ends: { kind: "rounds", rounds: 2 })
    slowed = { kind: "count_down_round", effect_id: effects.last.id.to_s }

    assert_equal [ 1 ], change(**slowed)["conditions"].sole["effects"].map { |effect| effect.dig("ends", "rounds") }

    assert_empty change(**slowed)["conditions"]

    assert_refused ENDED, **slowed
  end

  test "a condition with no round count can't be counted down" do
    prone = add("Prone", condition: condition("prone"))

    assert_refused "Prone doesn't end after a number of rounds.", kind: "count_down_round", effect_id: prone.id.to_s
  end

  test "only the player's own active conditions can be changed" do
    thorn = Character.find_by!(name: "Thorn Grimsby")
    cast = { source_instance_key: @hex.source_instance_key, expiry_triggers: %w[concentration_end] }
    paralyzed = add("Hold person", condition: condition("paralyzed"), source_kind: "external", remaining_rounds: 10,
      rounds_tick_on: "end_of_target_turn", **cast)
    exhaustion = add("Exhaustion", condition: condition("exhaustion"), state: { level: 2 })
    unconscious = automatic_unconscious
    refusals = {
      unconscious.id.to_s => "Unconscious stays until hit points rise above 0.",
      paralyzed.id.to_s => "Only conditions you added can be changed here.",
      @hex.id.to_s => ENDED,
      exhaustion.id.to_s => ENDED,
      add("Prone", character: thorn, condition: condition("prone")).id.to_s => ENDED,
      "#{add("Prone", condition: condition("prone")).id}oops" => ENDED,
    }

    refusals.each do |effect_id, message|
      [
        { kind: "remove_condition" }, { kind: "count_down_round" }, { kind: "set_condition_end", ends: BY_HAND },
      ].each { |body| assert_refused message, **body, effect_id: effect_id }
    end
  end

  test "at 0 hit points, removing the player's own Unconscious leaves the automatic one" do
    @brenna.update!(current_hit_points: 0)
    automatic = automatic_unconscious
    own = add("Unconscious", condition: condition("unconscious"))
    sheet = change(kind: "remove_condition", effect_id: own.id.to_s)

    assert_equal [ [ automatic.id.to_s, "zero_hit_points" ] ],
      sheet["conditions"].sole["effects"].map { |effect| effect.values_at("id", "source") }
  end

  test "ending concentration takes what the spell caused with it" do
    add("Hexed", source_kind: "character_spell", source_character: @brenna, condition: condition("frightened"),
      source_instance_key: @hex.source_instance_key, expiry_triggers: %w[concentration_end])
    prone = add("Prone", condition: condition("prone"))
    assert_versions_added(1) { change(kind: "end_concentration", effect_id: @hex.id.to_s) }

    assert_nil response.parsed_body["concentration"]

    assert_equal [ prone ], effects
  end

  test "an id that isn't the current concentration leaves the spell active" do
    earlier = @hex.id
    @hex.destroy!
    current = add("Hold person", is_concentration: true, source_instance_key: SecureRandom.uuid)
    prone = add("Prone", condition: condition("prone"))

    [ earlier, prone.id, "#{current.id}oops" ].each do |id|
      assert_refused "Concentration on that spell has already ended.", kind: "end_concentration", effect_id: id.to_s
    end

    assert_equal [ current, prone ], effects
  end

  private

  def status_path(character_id) = "/api/v1/characters/#{character_id}/status"

  # Sends a change with the sheet's own version, unless the body has another.
  def change(**body)
    patch status_path(@brenna.id), params: { lock_version: @brenna.reload.lock_version, **body }, headers: HEADERS, as: :json
    response.parsed_body
  end

  def assert_versions_added(count, &block)
    assert_difference(-> { @brenna.reload.lock_version }, count, &block)
  end

  def assert_refused(message, **body)
    before = get_sheet(@brenna)
    reply = change(**body)

    assert_response :unprocessable_entity, body.to_s

    assert_equal({ "error" => { "code" => "invalid_input", "message" => message } }, reply, body.to_s)

    assert_equal before, get_sheet(@brenna), body.to_s
  end

  def add(name, character: @brenna, **attributes)
    character.character_effects.create!(effect_key: SecureRandom.uuid, name: name, **attributes)
  end

  def automatic_unconscious
    add("Unconscious", condition: condition("unconscious"), source_kind: "character", source_character: @brenna,
      expiry_triggers: %w[hit_points_regained])
  end

  def condition(key) = Condition.find_by!(external_key: key)

  def effects = CharacterEffect.where(character: @brenna).order(:id).to_a
end
