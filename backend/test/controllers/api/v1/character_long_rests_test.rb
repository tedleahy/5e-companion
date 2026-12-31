require "test_helper"
require "support/write_assertions"

# character_rests_test.rb sends the shared examples, long rests included, and covers what both lengths share.
class Api::V1::CharacterLongRestsTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @vesper = Character.find_by!(name: "Vesper Quill")
    @wizard, @rogue = [ "Wizard hit dice", "Rogue hit dice" ].map { |name| @vesper.character_resources.find_by!(name: name) }
  end

  teardown { Current.reset }

  test "a preview can be repeated, and says what confirming saves" do
    exhaust(2)
    before = get_sheet(@brenna)
    preview = rest(@brenna, "rest/preview", ate_and_drank: true)

    assert_equal preview, rest(@brenna, "rest/preview", ate_and_drank: true)

    assert_equal before, get_sheet(@brenna)

    saved = rest(@brenna, ate_and_drank: true)

    assert_equal saved, get_sheet(@brenna)

    assert_equal before["lock_version"] + 1, saved["lock_version"]

    pools = saved["resources"].to_h { |pool| [ pool["name"], pool["current"] ] }
    current = {
      "Hit points" => saved.dig("hit_points", "current"),
      "Temporary hit points" => saved.dig("hit_points", "temporary"),
      "Pact magic" => pools["Pact magic"],
      "Hit dice" => pools["Hit dice"],
      "Exhaustion" => saved["exhaustion_level"],
    }

    assert_equal current, preview["changes"].to_h { |row| row.values_at("name", "after") }
  end

  test "hit points rise only to a known maximum, and are never lowered" do
    {
      [ 12, nil ] => 12,
      [ 30, 26 ] => 30,
      [ 1, 26 ] => 26,
    }.each do |(current, maximum), after|
      @vesper.reload.update!(current_hit_points: current, maximum_hit_points: maximum)
      rows = rest(@vesper, "rest/preview")["changes"].select { |row| row["kind"] == "hit_points" }

      assert_equal current == after ? [] : [ after ], rows.pluck("after"), [ current, maximum ]

      assert_equal [ after, maximum ], rest(@vesper)["hit_points"].values_at("current", "maximum")
    end
  end

  test "a long rest needs known hit points at the start" do
    @vesper.update!(current_hit_points: nil, temporary_hit_points: 4)
    assert_refused "A long rest needs current hit points, and this character's aren't recorded."
  end

  test "known short-rest and long-rest pools below their maximum refill, and nothing else does" do
    {
      "1st-level slots" => 6, "2nd-level slots" => 3, "3rd-level slots" => 1, "Arcane recovery" => 0, "Portent" => 3,
      "Wizard hit dice" => 5,
    }.each { |name, current| @vesper.character_resources.find_by!(name: name).update!(current: current) }
    # The class table's Rage has no limit at level 20.
    barbarian = @vesper.character_classes.create!(name: "Barbarian", level: 20, position: 2,
      catalog_class: CatalogClass.find_by!(external_key: "barbarian"))
    add_pool("Rage", current: 1, reset_on: "long_rest", character_class: barbarian)
    add_pool("Second wind", current: 0, reset_on: "short_rest", maximum_override: 1)
    add_pool("Favor", current: 1, reset_on: "long_rest")
    add_pool("Wand", current: 1, reset_on: "dawn", maximum_override: 3)
    add_pool("Token", current: 0, reset_on: "manual", maximum_override: 2)
    changes = [
      [ "Hit points", "All of them", 12, 26 ],
      [ "Spell slots", "3rd level. 1st and 2nd are full.", 10, 11 ],
      [ "Arcane recovery", "Back after a long rest", 0, 1 ],
      [ "Second wind", "Also back after a short rest", 0, 1 ],
    ]
    unchanged = [
      [ "Favor", "No maximum recorded, so resting can't refill it", 1, nil ],
      [ "Wand", "Back at dawn", 1, 3 ],
      [ "Token", "Refilled by hand, never by resting", 0, 2 ],
    ]
    counts = @vesper.character_resources.pluck(:name, :current).to_h
    preview = rest(@vesper, "rest/preview")

    assert_equal changes, rows(preview["changes"], "before", "after")

    assert_equal unchanged, rows(preview["unchanged"], "current", "maximum")

    rest(@vesper)

    assert_equal counts.merge("3rd-level slots" => 2, "Arcane recovery" => 1, "Second wind" => 1),
      @vesper.character_resources.pluck(:name, :current).to_h
  end

  test "effects that list a long rest end with what they caused, and one that lists only a short rest stays" do
    hex = @brenna.character_effects.sole
    ending = [
      hex,
      add_effect("Hexed", expiry_triggers: %w[concentration_end], source_kind: "external",
        source_instance_key: hex.source_instance_key),
      add_effect("Cursed", expiry_triggers: %w[short_rest long_rest]),
    ]
    staying = [
      add_effect("Blinded", expiry_triggers: %w[short_rest]),
      add_effect("Slowed", remaining_rounds: 2, rounds_tick_on: "end_of_target_turn"),
    ]
    preview = rest(@brenna, "rest/preview")

    assert_equal ending.map { |effect| effect.id.to_s }, preview["ends"].pluck("effect_id")

    assert_equal [ [ "Blinded", "Until a short rest" ], [ "Slowed", "2 rounds left" ] ], rows(preview["unchanged"].first(2))

    rest(@brenna)

    assert_equal staying, @brenna.character_effects.order(:id)
  end

  # Vesper has 5 wizard dice and 2 rogue dice, so 3 can come back.
  test "one allowance of half the total covers every pool, largest dice first" do
    {
      { @wizard => 3, @rogue => 2 } => [ 2, false, [ [ "Wizard hit dice", 6, 2, 2 ] ] ],
      { @wizard => 0, @rogue => 3 } => [ 3, false, [ [ "Wizard hit dice", 6, 5, 3 ] ] ],
      { @wizard => 3, @rogue => 1 } => [ 3, false, [ [ "Rogue hit dice", 8, 1, 1 ], [ "Wizard hit dice", 6, 2, 2 ] ] ],
      { @wizard => 2, @rogue => 1 } => [ 3, true, [ [ "Rogue hit dice", 8, 1, 1 ], [ "Wizard hit dice", 6, 3, 2 ] ] ],
      { @wizard => 5, @rogue => 2 } => [ 0, false, [] ],
    }.each do |counts, expected|
      counts.each { |pool, current| pool.update!(current: current) }

      assert_equal expected, recovery(rest(@vesper, "rest/preview")), counts.values
    end
  end

  test "dice of unknown size come back last, and a pool the split leaves out keeps its row" do
    @rogue.update!(current: 0)
    add_pool("Sidekick hit dice", key: "hit_dice", current: 0, reset_on: "long_rest", maximum_override: 1)
    pools = [ [ "Rogue hit dice", 8, 2, 2 ], [ "Wizard hit dice", 6, 2, 2 ], [ "Sidekick hit dice", nil, 1, 0 ] ]
    detail = "Up to half of 8 between all three pools, so 4"
    preview = rest(@vesper, "rest/preview")

    assert_equal [ 4, true, pools ], recovery(preview)

    assert_equal [ [ "Rogue hit dice", detail, 0, 2 ], [ "Wizard hit dice", detail, 3, 5 ], [ "Sidekick hit dice", detail, 0, 0 ] ],
      rows(preview["changes"].select { |row| row["kind"] == "hit_dice" }, "before", "after")
  end

  test "a character with one hit die gets it back" do
    @brenna.character_classes.sole.update!(level: 1)
    @brenna.character_resources.find_by!(key: "hit_dice").update!(current: 0)

    assert_includes rows(rest(@brenna, "rest/preview")["changes"], "before", "after"),
      [ "Hit dice", "Up to half of 1, but at least 1", 0, 1 ]
  end

  # The shared examples cover a split between two pools with dice missing.
  test "a split can give 0 to a pool with no dice missing" do
    @rogue.update!(current: 1)
    @wizard.update!(current: 5)
    rest(@vesper, recovery: [ back(@rogue, 1), back(@wizard, 0) ])

    assert_equal [ 2, 5 ], [ @rogue, @wizard ].map { |pool| pool.reload.current }
  end

  test "a split this sheet can't take is refused by the preview and the rest alike" do
    @rogue.update!(current: 0)
    brennas = @brenna.character_resources.find_by!(key: "hit_dice")
    portent = @vesper.character_resources.find_by!(key: "portent")
    {
      [ back(@rogue, 2), back(brennas, 1) ] => "Those hit dice aren't on this sheet.",
      [ back(@rogue, 2), back(portent, 1) ] => "Those hit dice aren't on this sheet.",
      [ back(@wizard, 3) ] => "Wizard hit dice: 2 to recover at most.",
      [ back(@rogue, 2), back(@rogue, 1) ] => "Rogue hit dice: 2 to recover at most.",
      [ back(@rogue, 2), back(@wizard, 2) ] => "Recovered hit dice have to add up to 3.",
      [ back(@rogue, 2) ] => "Recovered hit dice have to add up to 3.",
    }.each { |split, message| assert_refused(message, recovery: split) }
  end

  test "food and drink matter only with exhaustion, where yes lowers it by one and no leaves it" do
    preview = rest(@brenna, "rest/preview", ate_and_drank: true)

    assert_equal [], preview["needs"]

    assert_not_includes preview["changes"].pluck("kind"), "exhaustion"

    exhaust(1)
    hungry = rest(@brenna, "rest/preview", ate_and_drank: false)

    assert_equal [], hungry["needs"]

    assert_includes rows(hungry["unchanged"], "current"), [ "Exhaustion", "One level lower with food and drink", 1 ]

    assert_equal 1, rest(@brenna, ate_and_drank: false)["exhaustion_level"]

    fed = rest(@brenna, "rest/preview", ate_and_drank: true)

    assert_equal [ [ "Exhaustion", "One level lower with food and drink", 1, 0 ] ], rows(fed["changes"], "before", "after")

    assert_equal [], fed["ends"]

    assert_equal 0, rest(@brenna, ate_and_drank: true)["exhaustion_level"]

    assert_empty @brenna.character_effects.reload
  end

  test "a rest that changes nothing adds no version" do
    rested = rest(@vesper)

    assert_equal [], rest(@vesper, "rest/preview")["changes"]

    assert_equal rested, rest(@vesper)
  end

  # Version 0 is stale after the touch, so bodies sending 0 show malformed input comes before stale_version.
  test "a malformed body is refused before the version is checked" do
    @vesper.touch
    before = get_sheet(@vesper)
    refusal = { "code" => "invalid_input", "message" => "That change couldn't be read. Reload the sheet and try again." }
    valid = { lock_version: 0, length: "long", recovery: nil, ate_and_drank: nil }
    bodies = {
      "no recovery" => valid.except(:recovery),
      "no answer" => valid.except(:ate_and_drank),
      "an answer in words" => valid.merge(ate_and_drank: "yes"),
      "a recovery that isn't a list" => valid.merge(recovery: back(@wizard, 2)),
      "a pool that isn't an object" => valid.merge(recovery: [ 2 ]),
      "a null beside a split that adds up" => valid.merge(recovery: [ nil, back(@wizard, 2) ]),
      "a numeric id" => valid.merge(recovery: [ { resource_id: @wizard.id, count: 2 } ]),
      "a count below 0" => valid.merge(recovery: [ back(@wizard, -1) ]),
      "a fractional count" => valid.merge(recovery: [ back(@wizard, 1.5) ]),
    }

    bodies.to_a.product([ "rest", "rest/preview" ]).each do |(problem, body), path|
      post "/api/v1/characters/#{@vesper.id}/#{path}", params: body, headers: HEADERS, as: :json

      assert_response :unprocessable_content, "#{path}: #{problem}"

      assert_equal({ "error" => refusal }, response.parsed_body, "#{path}: #{problem}")
    end

    assert_equal before, get_sheet(@vesper)
  end

  test "a stale preview and the same rest sent twice are refused" do
    version = @vesper.lock_version
    saved = rest(@vesper)

    [ "rest", "rest/preview" ].each do |path|
      assert_equal({ "error" => { "code" => "stale_version" } }, rest(@vesper, path, version: version, status: :conflict))
    end

    assert_equal saved, get_sheet(@vesper)
  end

  test "a failure at the end undoes the hit points, dice, resources, effects, exhaustion and version" do
    exhaust(2)
    before = get_sheet(@brenna)

    # Only the reply calls to_h, after everything is saved.
    failing = Class.new(CharacterSheet) { def to_h = raise(CharacterWrite::Invalid, "Too late.") }
    refusal = stub_const(Object, :CharacterSheet, failing) do
      rest(@brenna, ate_and_drank: true, status: :unprocessable_content)
    end

    assert_equal "Too late.", refusal.dig("error", "message")

    assert_equal before, get_sheet(@brenna)
  end

  private

  # Sends a well-formed long rest, with the version the database has now unless one is given.
  #
  # @return [Hash] - The reply.
  def rest(character, path = "rest", recovery: nil, ate_and_drank: nil, version: character.reload.lock_version, status: :ok)
    post "/api/v1/characters/#{character.id}/#{path}", headers: HEADERS, as: :json,
      params: { lock_version: version, length: "long", recovery: recovery, ate_and_drank: ate_and_drank }

    assert_response status

    response.parsed_body
  end

  # Checks that both endpoints refuse Vesper's long rest, and that nothing changes.
  def assert_refused(message, **choices)
    before = get_sheet(@vesper)
    [ "rest", "rest/preview" ].each do |path|
      assert_equal({ "error" => { "code" => "invalid_input", "message" => message } },
        rest(@vesper, path, **choices, status: :unprocessable_content), path)
    end

    assert_equal before, get_sheet(@vesper)
  end

  def back(pool, count) = { resource_id: pool.id.to_s, count: count }

  # What the player reads in some preview rows, with the numbers beside it.
  def rows(list, *numbers) = list.map { |row| row.values_at("name", "detail", *numbers) }

  # The dice coming back, whether they could be split another way, and each pool's part.
  def recovery(preview)
    preview["recovery"].values_at("total", "adjustable") <<
      preview.dig("recovery", "pools").map { |pool| pool.values_at("name", "die", "missing", "recovered") }
  end

  def exhaust(level) = add_effect("Exhaustion", state: { level: level }, condition: Condition.srd("exhaustion"))

  def add_effect(name, **attributes)
    CharacterEffect.create!(character: @brenna, effect_key: SecureRandom.uuid, name: name, **attributes)
  end

  def add_pool(name, key: name.parameterize(separator: "_"), **attributes)
    @vesper.character_resources.create!(name: name, key: key, **attributes)
  end
end
