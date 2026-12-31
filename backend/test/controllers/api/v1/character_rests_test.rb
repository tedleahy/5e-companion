require "test_helper"
require "support/write_assertions"

class Api::V1::CharacterRestsTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @hex = @brenna.character_effects.sole
    @dice = @brenna.character_resources.find_by!(key: "hit_dice")
  end

  teardown { Current.reset }

  test "every shared short rest example gets its preview, status, version and whole sheet" do
    assert_write_examples(write_examples("rest").select { |row| row.dig("request", "body", "length") == "short" })
  end

  test "a preview can be repeated, and says what confirming saves" do
    before = get_sheet(@brenna)
    roll = [ spend(2, faces: [ 6, 5 ]) ]
    preview = rest(roll, "rest/preview")

    assert_equal preview, rest(roll, "rest/preview")

    assert_equal before, get_sheet(@brenna)

    saved = rest(roll)

    assert_equal saved, get_sheet(@brenna)

    assert_equal before["lock_version"] + 1, saved["lock_version"]

    outcomes = preview["changes"].map do |row|
      pool = saved["resources"].find { |resource| resource["id"] == row["resource_id"] }
      [ row["after"], (pool || saved["hit_points"])["current"] ]
    end

    assert_equal [ [ 2, 2 ], [ 44, 44 ], [ 2, 2 ] ], outcomes
  end

  test "each spend adds Constitution per die, rounds its average down and never heals less than 0" do
    {
      [ 14, spend(1) ] => 6,
      [ 14, spend(3) ] => 19,
      [ 4, spend(2, faces: [ 1, 2 ]) ] => 0,
      [ 4, spend(2, faces: [ 8, 1 ]) ] => 3,
      [ 4, spend(2, total: 9) ] => 3,
      [ 4, spend(1) ] => 1,
    }.each do |(constitution, dice), healing|
      @brenna.reload.update!(constitution: constitution)

      assert_equal healing, rest([ dice ], "rest/preview").dig("spending", "spends", 0, "healing"), [ constitution, dice ]
    end
  end

  # At a Constitution of 4, the first die alone would take 2 hit points away.
  test "spends from one pool are added up, and none of them takes healing from another" do
    @brenna.update!(constitution: 4)
    dice = [ spend(1, faces: [ 1 ]), spend(2, faces: [ 8, 3 ]) ]
    expected = [
      [ "Pact magic", "The 3rd-level slot spent", 1, 2 ],
      [ "Hit points", "5 from the hit dice", 31, 36 ],
      [ "Hit dice", "3 spent to heal", 4, 1 ],
    ]

    assert_equal expected, rows(rest(dice, "rest/preview")["changes"], "before", "after")

    saved = rest(dice)

    assert_equal 36, saved.dig("hit_points", "current")

    assert_equal 1, @dice.reload.current
  end

  test "dice spent at full hit points say that nothing fits" do
    @brenna.update!(current_hit_points: 44)

    assert_includes rows(rest([ spend(1, faces: [ 5 ]) ], "rest/preview")["changes"], "before", "after"),
      [ "Hit points", "7 from the hit dice, and 0 fit", 44, 44 ]
  end

  test "only known short-rest pools below their maximum refill" do
    @brenna.character_resources.find_by!(key: "pact_magic").update!(maximum_override: 3)
    @brenna.character_resources.find_by!(key: "dark_ones_own_luck").update!(current: 0)
    # The class table's Rage has no limit at level 20.
    barbarian = @brenna.character_classes.create!(name: "Barbarian", level: 20, position: 1,
      catalog_class: CatalogClass.find_by!(external_key: "barbarian"))
    add_pool("Rage", current: 1, reset_on: "short_rest", key: "rage", character_class: barbarian)
    add_pool("Second wind", current: 3, reset_on: "short_rest", maximum_override: 1)
    add_pool("Favor", current: 1, reset_on: "short_rest")
    add_pool("Wand", current: 1, reset_on: "dawn", maximum_override: 3)
    add_pool("Token", current: 0, reset_on: "manual", maximum_override: 2)
    add_pool("Arcane recovery", current: 1, reset_on: "long_rest", maximum_override: 1, key: "arcane_recovery")
    # Together these are over their maximum, which mustn't hide the slot spent at 2nd level.
    add_pool("1st-level slots", current: 6, reset_on: "long_rest", maximum_override: 4, key: "spell_slot_1")
    add_pool("2nd-level slots", current: 1, reset_on: "long_rest", maximum_override: 2, key: "spell_slot_2")
    add_pool("3rd-level slots", current: 2, reset_on: "long_rest", maximum_override: 2, key: "spell_slot_3")
    refilled = [
      [ "Pact magic", "The two 3rd-level slots spent", 1, 3 ],
      [ "Dark One's own luck", "Back after a short rest", 0, 1 ],
    ]
    unchanged = [
      [ "Hex", "Concentration, 8 hours at 3rd level. An hour's rest doesn't reach it.", nil, nil ],
      [ "Spell slots", "Back after a long rest", 9, 8 ],
      [ "Ring of spell storing", "Refilled by casting into it, never by resting", 3, 5 ],
      [ "Favor", "No maximum recorded, so resting can't refill it", 1, nil ],
      [ "Wand", "Back at dawn", 1, 3 ],
      [ "Token", "Refilled by hand, never by resting", 0, 2 ],
    ]
    counts = @brenna.character_resources.pluck(:name, :current).to_h
    preview = rest([], "rest/preview")

    assert_equal refilled, rows(preview["changes"], "before", "after")

    assert_equal unchanged, rows(preview["unchanged"], "current", "maximum")

    rest([])

    assert_equal counts.merge("Pact magic" => 3, "Dark One's own luck" => 1),
      @brenna.character_resources.pluck(:name, :current).to_h
  end

  # Hit points start above 0, so healing doesn't end what waits for them to rise above it.
  test "effects due on a short rest end with what they caused, and the rest say why they stay" do
    @hex.update!(expiry_triggers: %w[short_rest long_rest])
    cast = { source_kind: "external", source_instance_key: @hex.source_instance_key }
    ending = [
      @hex,
      add_effect("Hexed", expiry_triggers: %w[concentration_end], **cast),
      add_effect("Cursed", expiry_triggers: %w[short_rest long_rest]),
      add_effect("Blinded", expiry_triggers: %w[short_rest]),
    ]
    staying = [
      add_effect("Bleeding", source_kind: "external", expiry_triggers: %w[hit_points_regained]),
      add_effect("Charmed", expiry_triggers: %w[long_rest]),
      add_effect("Slowed", remaining_rounds: 1, rounds_tick_on: "end_of_target_turn"),
      add_effect("Marked"),
      add_effect("Exhaustion", state: { level: 2 }, condition: Condition.srd("exhaustion")),
      add_effect("Blessed", expiry_triggers: %w[concentration_end], source_kind: "external", source_instance_key: "Alarra's"),
      add_effect("Burning", expiry_triggers: %w[source_end], **cast),
    ]
    ends = [
      [ "Hex", "Concentration, 1 hour at 3rd level" ],
      [ "Hexed", "Concentration ends" ],
      [ "Cursed", "Any rest" ],
      [ "Blinded", "A short rest" ],
    ]
    unchanged = [
      [ "Bleeding", "Until hit points rise above 0", nil, nil ],
      [ "Charmed", "Until a long rest", nil, nil ],
      [ "Slowed", "1 round left", nil, nil ],
      [ "Marked", "Until you end it", nil, nil ],
      [ "Exhaustion", "Only a long rest can lower it", 2, 6 ],
      [ "Blessed", "Until concentration ends", nil, nil ],
      [ "Burning", "Until its source ends", nil, nil ],
      [ "Ring of spell storing", "Refilled by casting into it, never by resting", 3, 5 ],
    ]
    preview = rest([ spend(1, faces: [ 5 ]) ], "rest/preview")

    assert_equal ends, rows(preview["ends"])

    assert_equal ending.map { |effect| effect.id.to_s }, preview["ends"].pluck("effect_id")

    assert_equal unchanged, rows(preview["unchanged"], "current", "maximum")

    rest([ spend(1, faces: [ 5 ]) ])

    assert_equal staying, @brenna.character_effects.order(:id)
  end

  test "a concentration that isn't stored in hours says what's left, and leaves out an unknown casting level" do
    {
      { remaining_rounds: 10, rounds_tick_on: "end_of_target_turn", expiry_triggers: [] } => "Concentration, 10 rounds left",
      { remaining_rounds: nil, rounds_tick_on: nil, expiry_triggers: [] } => "Concentration, until you end it",
      { expiry_triggers: %w[long_rest], source_character_spell: nil } =>
        "Concentration, 8 hours. An hour's rest doesn't reach it.",
    }.each do |stored, detail|
      @hex.update!(stored)

      assert_equal detail, rest([], "rest/preview").dig("unchanged", 0, "detail")
    end
  end

  test "healing from 0 ends the automatic Unconscious and what the rest ends, in one version" do
    @brenna.update!(current_hit_points: 0, death_save_failures: 2)
    unconscious = Condition.srd("unconscious")
    own = add_effect("Unconscious", condition: unconscious)
    ending = [
      add_effect("Unconscious", condition: unconscious, source_kind: "character", source_character: @brenna,
        expiry_triggers: %w[hit_points_regained]),
      add_effect("Poisoned", expiry_triggers: %w[short_rest long_rest]),
    ]
    version = @brenna.reload.lock_version

    assert_equal ending.map { |effect| effect.id.to_s },
      rest([ spend(1, faces: [ 5 ]) ], "rest/preview")["ends"].pluck("effect_id")

    saved = rest([ spend(1, faces: [ 5 ]) ])

    assert_equal version + 1, saved["lock_version"]

    assert_equal({ "successes" => 0, "failures" => 0 }, saved["death_saves"])

    assert_equal [ @hex, own ], @brenna.character_effects.order(:id)
  end

  # Mudge's only hit die has no known size, and these hit points aren't known either.
  test "a sparse sheet can rest without spending, and a rest that changes nothing adds no version" do
    mudge = Character.find_by!(name: "Mudge Tealeaf")
    mudge.update!(current_hit_points: nil, maximum_hit_points: nil)
    before = get_sheet(mudge)
    pool = mudge.character_resources.sole
    expected = {
      "pools" => [
        { "resource_id" => pool.id.to_s, "name" => "Hit dice", "die" => nil, "available" => 1, "modifier" => 1 },
      ],
      "spends" => [],
    }
    preview = rest([], "rest/preview", character: mudge)

    assert_equal expected, preview["spending"]

    assert_equal [], preview["changes"]

    assert_equal before, rest([], character: mudge)
  end

  test "impossible spends are refused by the preview and the rest alike" do
    thorns = Character.find_by!(name: "Thorn Grimsby").character_resources.find_by!(key: "hit_dice")
    pact = @brenna.character_resources.find_by!(key: "pact_magic")
    not_a_pool = "Those hit dice aren't on this sheet."
    {
      [ spend(1, faces: [ 5 ], id: thorns.id) ] => not_a_pool,
      [ spend(1, faces: [ 5 ], id: pact.id) ] => not_a_pool,
      [ spend(1, faces: [ 5 ], id: "#{@dice.id}oops") ] => not_a_pool,
      [ spend(3, total: 9), spend(2, total: 9) ] => "Hit dice: 4 left to spend.",
      [ spend(2, faces: [ 5, 9 ]) ] => "A d8 rolls from 1 to 8.",
      [ spend(2, faces: [ 0, 5 ]) ] => "A d8 rolls from 1 to 8.",
      [ spend(2, total: 1) ] => "2d8 rolls from 2 to 16.",
      [ spend(2, total: 17) ] => "2d8 rolls from 2 to 16.",
    }.each { |dice, message| assert_refused(message, dice) }

    @dice.update!(state: {})
    @dice.character_class.update!(catalog_class: nil)
    assert_refused "Hit dice: the size of the die isn't recorded.", [ spend(1, faces: [ 5 ]) ]
  end

  test "spending needs known hit points" do
    @brenna.update!(maximum_hit_points: nil)
    assert_refused "Healing needs a maximum, and this character's isn't recorded.", [ spend(1, faces: [ 5 ]) ]

    @brenna.reload.update!(current_hit_points: nil)
    assert_refused "Healing needs current hit points, and this character's aren't recorded.", [ spend(1, faces: [ 5 ]) ]
  end

  # Version 0 is stale after the touch, so bodies sending 0 show malformed input comes before stale_version.
  test "a malformed body is refused before the version is checked" do
    @brenna.touch
    before = get_sheet(@brenna)
    refusal = { "code" => "invalid_input", "message" => "That change couldn't be read. Reload the sheet and try again." }
    valid = { lock_version: 0, length: "short", hit_dice: [] }
    bodies = {
      "no version" => valid.except(:lock_version),
      "length in the address but not in the body" => valid.except(:length),
      "a long rest, until 3.4b" => { lock_version: 0, length: "long", recovery: nil, ate_and_drank: nil },
      "missing hit dice" => valid.except(:hit_dice),
      "hit dice that aren't a list" => valid.merge(hit_dice: spend(1)),
      "a spend that isn't an object" => valid.merge(hit_dice: [ 1 ]),
      "a numeric id" => valid.merge(hit_dice: [ spend(1).merge(resource_id: @dice.id) ]),
      "no dice" => valid.merge(hit_dice: [ spend(0) ]),
      "a string count" => valid.merge(hit_dice: [ spend("1") ]),
      "a face missing" => valid.merge(hit_dice: [ spend(2, faces: [ 5 ]) ]),
      "a fractional face" => valid.merge(hit_dice: [ spend(1, faces: [ 1.5 ]) ]),
      "a string total" => valid.merge(hit_dice: [ spend(1, total: "5") ]),
      "faces and a total" => valid.merge(hit_dice: [ spend(1, faces: [ 5 ], total: 5) ]),
      "JSON cut short" => "{",
    }

    bodies.to_a.product([ "rest", "rest/preview" ]).each do |(problem, body), path|
      post "/api/v1/characters/#{@brenna.id}/#{path}?length=short", params: body.is_a?(String) ? body : body.to_json,
        headers: HEADERS.merge("Content-Type" => "application/json")

      assert_response :unprocessable_content, "#{path}: #{problem}"

      assert_equal({ "error" => refusal }, response.parsed_body, "#{path}: #{problem}")
    end

    assert_equal before, get_sheet(@brenna)
  end

  test "both endpoints need a token and the player's own character first" do
    [ "rest", "rest/preview" ].each { |path| assert_owner_only(:post, path) }
  end

  # The second request is also impossible, with 2 dice left, so the version is checked first.
  test "the same spend sent twice is taken once" do
    version = @brenna.lock_version
    roll = [ spend(3, faces: [ 1, 1, 1 ]) ]
    saved = rest(roll)

    [ "rest", "rest/preview" ].each do |path|
      assert_equal({ "error" => { "code" => "stale_version" } },
        rest(roll, path, version: version, status: :conflict))
    end

    assert_equal saved, get_sheet(@brenna)
  end

  test "a failure at the end undoes the healing, dice, resources, effects and version" do
    add_effect("Poisoned", expiry_triggers: %w[short_rest long_rest])
    before = get_sheet(@brenna)

    assert_raises(CharacterWrite::Invalid) do
      CharacterWrite.call(@brenna, before["lock_version"]) do |character, rows|
        ShortRest.new(character, [ spend(2, faces: [ 6, 5 ]).stringify_keys ]).take(rows)
        character.save!
        raise CharacterWrite::Invalid, "Too late."
      end
    end

    assert_equal before, get_sheet(@brenna)
  end

  private

  # Sends a well-formed short rest, with the version the database has now unless one is given.
  #
  # @return [Hash] - The reply.
  def rest(dice, path = "rest", character: @brenna, version: character.reload.lock_version, status: :ok)
    post "/api/v1/characters/#{character.id}/#{path}", headers: HEADERS, as: :json,
      params: { lock_version: version, length: "short", hit_dice: dice }

    assert_response status

    response.parsed_body
  end

  # Dice from Brenna's pool. Without faces or a total it's an estimate.
  def spend(count, faces: nil, total: nil, id: @dice.id)
    { resource_id: id.to_s, count: count, faces: faces, total: total }
  end

  def assert_refused(message, dice)
    before = get_sheet(@brenna)
    [ "rest", "rest/preview" ].each do |path|
      expected = { "error" => { "code" => "invalid_input", "message" => message } }

      assert_equal expected, rest(dice, path, status: :unprocessable_content), path
    end

    assert_equal before, get_sheet(@brenna)
  end

  # What the player reads in some preview rows, with the numbers beside it.
  def rows(list, *numbers) = list.map { |row| row.values_at("name", "detail", *numbers) }

  def add_effect(name, **attributes)
    CharacterEffect.create!(character: @brenna, effect_key: SecureRandom.uuid, name: name, **attributes)
  end

  def add_pool(name, key: name.parameterize(separator: "_"), **attributes)
    @brenna.character_resources.create!(name: name, key: key, **attributes)
  end
end
