require "test_helper"
require "support/write_assertions"

class Api::V1::CharacterResourcesTest < ActionDispatch::IntegrationTest
  include WriteAssertions

  JSON_HEADERS = HEADERS.merge("Content-Type" => "application/json").freeze

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @pact = @brenna.character_resources.find_by!(key: "pact_magic")
  end

  teardown { Current.reset }

  test "every shared example gets its status, version and whole sheet" do
    assert_write_examples write_examples("resources")
  end

  test "requires bearer authentication" do
    patch resource_path(@brenna.id, @pact.id), params: { lock_version: @brenna.lock_version, current: 0 }, as: :json

    assert_response :unauthorized

    assert_equal "unauthorized", response.parsed_body.dig("error", "code")

    assert_equal 1, @pact.reload.current
  end

  # The bodies are malformed too, so this also shows that the character is looked up first.
  test "missing, malformed and other users' characters have the same not_found response" do
    orik = Character.find_by!(name: "Orik Stonehand")

    [ 0, orik.id, "#{@brenna.id}oops" ].each do |id|
      [ { current: "bad" }.to_json, "{" ].each do |body|
        patch resource_path(id, @pact.id), params: body, headers: JSON_HEADERS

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
      "no version" => { current: 0 },
      "a version that isn't a number" => { lock_version: "1", current: 0 },
      "current in the address but not in the body" => { lock_version: saved },
      "current that is null" => { lock_version: 0, current: nil },
      "current that isn't an integer" => { lock_version: 0, current: "1" },
      "fractional current" => { lock_version: 0, current: 1.5 },
      "boolean current" => { lock_version: 0, current: true },
      "negative current" => { lock_version: 0, current: -1 },
      "current past the 32-bit integer limit" => { lock_version: 0, current: 2_147_483_648 },
      "JSON cut short" => "{",
    }

    malformed.each do |problem, body|
      body = body.to_json unless body.is_a?(String)
      patch "#{resource_path(@brenna.id, @pact.id)}?current=0", params: body, headers: JSON_HEADERS

      assert_response :unprocessable_entity, problem

      assert_equal "invalid_input", response.parsed_body.dig("error", "code"), problem

      assert_match(/\A[A-Z].+\.\z/, response.parsed_body.dig("error", "message"), problem)
    end

    assert_equal [ 1, saved ], [ @pact.reload.current, @brenna.reload.lock_version ]
  end

  test "a stale version is refused before looking up the resource" do
    @brenna.touch
    alarra = Character.find_by!(name: "Alarra Vane")
    alarra_pool = alarra.character_resources.first!
    disabled = @brenna.character_resources.create!(
      key: "disabled_pool", name: "Disabled pool", current: 0, maximum_override: 0, reset_on: "long_rest",
    )

    [ 0, "#{@pact.id}oops", "#{@pact.id}.1", alarra_pool.id, disabled.id ].each do |resource_id|
      patch resource_path(@brenna.id, resource_id), params: { lock_version: 0, current: 0 },
        headers: HEADERS, as: :json

      assert_response :conflict, "resource #{resource_id}"

      assert_equal({ "error" => { "code" => "stale_version" } }, response.parsed_body, "resource #{resource_id}")
    end
  end

  test "missing, malformed and disabled resources are not found" do
    cleric = CatalogClass.find_by!(external_key: "cleric")
    novice = @brenna.user.characters.create!(
      name: "Novice", rules_version: "2014", token_ink: "#2560b0",
      strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 14, charisma: 10,
    )
    novice_class = novice.character_classes.create!(catalog_class: cleric, name: cleric.name, level: 1, position: 0)
    derived_zero = novice.character_resources.create!(
      key: "channel_divinity", name: "Channel divinity", current: 0,
      reset_on: "short_rest", character_class: novice_class,
    )
    overridden_zero = novice.character_resources.create!(
      key: "disabled_override", name: "Disabled override", current: 0,
      maximum_override: 0, reset_on: "long_rest",
    )

    [ 0, "#{derived_zero.id}oops", @pact.id, derived_zero.id, overridden_zero.id ].each do |resource_id|
      patch resource_path(novice.id, resource_id), params: { lock_version: novice.lock_version, current: 0 },
        headers: HEADERS, as: :json

      assert_response :not_found, "resource #{resource_id}"

      assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body, "resource #{resource_id}")
    end

    assert_equal 0, novice.reload.lock_version

    # A dotted ID whose prefix is a valid pool on this sheet must not be split into a format.
    brenna_version = @brenna.lock_version
    patch resource_path(@brenna.id, "#{@pact.id}.1"),
      params: { lock_version: brenna_version, current: 0 }, headers: HEADERS, as: :json

    assert_response :not_found

    assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)

    assert_equal [ 1, brenna_version ], [ @pact.reload.current, @brenna.reload.lock_version ]
  end

  test "refuses counts above a known maximum with singular wording and honors maximum overrides" do
    luck = @brenna.character_resources.find_by!(key: "dark_ones_own_luck")

    patch resource_path(@brenna.id, luck.id), params: { lock_version: @brenna.lock_version, current: 2 },
      headers: HEADERS, as: :json

    assert_response :unprocessable_entity

    assert_equal({ "error" => { "code" => "invalid_input", "message" => "Dark One's own luck has 1 use at most." } },
      response.parsed_body)

    @pact.update!(maximum_override: 3)

    patch resource_path(@brenna.id, @pact.id), params: { lock_version: @brenna.lock_version, current: 3 },
      headers: HEADERS, as: :json

    assert_response :ok

    assert_equal 3, @pact.reload.current

    patch resource_path(@brenna.id, @pact.id), params: { lock_version: @brenna.reload.lock_version, current: 4 },
      headers: HEADERS, as: :json

    assert_response :unprocessable_entity

    assert_equal({ "error" => { "code" => "invalid_input", "message" => "Pact magic has 3 uses at most." } },
      response.parsed_body)
  end

  test "refuses changes to an unlimited resource, even repeating its stored count" do
    barbarian_class = CatalogClass.find_by!(external_key: "barbarian")
    barbarian = @brenna.user.characters.create!(
      name: "Krag", rules_version: "2014", token_ink: "#2560b0",
      strength: 20, dexterity: 14, constitution: 18, intelligence: 8, wisdom: 10, charisma: 10,
    )
    klass = barbarian.character_classes.create!(
      catalog_class: barbarian_class, name: barbarian_class.name, level: 20, position: 0,
    )
    rage = barbarian.character_resources.create!(
      key: "rage", name: "Rage", current: 6, reset_on: "long_rest", character_class: klass,
    )

    [ 5, 6 ].each do |count|
      patch resource_path(barbarian.id, rage.id), params: { lock_version: barbarian.lock_version, current: count },
        headers: HEADERS, as: :json

      assert_response :unprocessable_entity, "current #{count}"

      assert_equal({ "error" => { "code" => "invalid_input", "message" => "Rage has unlimited uses." } },
        response.parsed_body, "current #{count}")
    end

    assert_equal [ 6, 0 ], [ rage.reload.current, barbarian.reload.lock_version ]
  end

  test "accepts non-negative counts up to the integer limit for a resource with an unknown maximum" do
    pool = @brenna.character_resources.create!(
      key: "custom_charges", name: "Custom charges", current: 2, reset_on: "manual",
    )

    [ 0, 12, 2_147_483_647 ].each do |count|
      version = @brenna.reload.lock_version
      patch resource_path(@brenna.id, pool.id), params: { lock_version: version, current: count },
        headers: HEADERS, as: :json

      assert_response :ok, "current #{count}"

      assert_equal version + 1, response.parsed_body.fetch("lock_version"), "current #{count}"

      assert_equal count, pool.reload.current, "current #{count}"
    end
  end

  test "changing Kethra's Lay on hands leaves her level-up draft on its original base version" do
    kethra = Character.find_by!(name: "Kethra Ironsong")
    lay_on_hands = kethra.character_resources.find_by!(key: "lay_on_hands")
    draft = kethra.character_draft
    starting_version = kethra.lock_version
    base_version = draft.base_character_lock_version

    patch resource_path(kethra.id, lay_on_hands.id), params: { lock_version: starting_version, current: 10 },
      headers: HEADERS, as: :json

    assert_response :ok

    assert_equal starting_version + 1, response.parsed_body.fetch("lock_version")

    assert_equal 10, lay_on_hands.reload.current

    assert_equal base_version, draft.reload.base_character_lock_version
  end

  private

  def resource_path(character_id, resource_id)
    "/api/v1/characters/#{character_id}/resources/#{resource_id}"
  end
end
