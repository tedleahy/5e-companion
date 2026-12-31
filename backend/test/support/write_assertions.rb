require "support/sheet_examples"

# Sends the shared write examples to the API and checks each reply. For request tests, with
# db/seeds.rb loaded first.
module WriteAssertions
  include SheetExamples

  HEADERS = { "Authorization" => "Bearer dev-character-list-token" }.freeze

  # Checks the status, version and whole sheet each example promises, against both the reply and a
  # fresh read. An example with a `preview` is previewed first, which must save nothing.
  #
  # @param examples [Array<Hash>] - Some or all of write_examples(file). Every one is undone afterwards.
  def assert_write_examples(examples)
    assert_not_empty examples

    examples.each do |example|
      # Not joinable, so the request opens a savepoint of its own. Sharing this transaction would undo
      # everything here at once, and hide whether a refused write had undone its own changes.
      ActiveRecord::Base.transaction(requires_new: true, joinable: false) do
        assert_write_example(example)
        raise ActiveRecord::Rollback
      end
    end
  end

  # Checks that a change needs a token, and then the player's own character, before its body is read. So every
  # body here is malformed.
  #
  # @param verb [Symbol] - The HTTP method.
  # @param path [String] - What follows the character's id, such as "rest".
  def assert_owner_only(verb, path)
    brenna = Character.find_by!(name: "Brenna Duskhollow")
    json = { "Content-Type" => "application/json" }
    process verb, "/api/v1/characters/#{brenna.id}/#{path}", params: "{", headers: json

    assert_response :unauthorized

    assert_equal "unauthorized", response.parsed_body.dig("error", "code")

    [ 0, Character.find_by!(name: "Orik Stonehand").id, "#{brenna.id}oops" ].each do |id|
      process verb, "/api/v1/characters/#{id}/#{path}", params: "{", headers: HEADERS.merge(json)

      assert_response :not_found

      assert_equal({ "error" => { "code" => "not_found" } }, response.parsed_body)
    end
  end

  def get_sheet(character)
    get "/api/v1/characters/#{character.id}", headers: HEADERS

    assert_response :ok

    response.parsed_body
  end

  private

  def assert_write_example(example)
    name = example.fetch("name")
    prepared = prepare_example(example)
    before = get_sheet(prepared.character)
    assert_preview(example, prepared, before) if example.key?("preview")
    process prepared.verb.downcase.to_sym, prepared.path, params: prepared.body, headers: HEADERS, as: :json

    assert_response example.dig("response", "status"), name

    reply = response.parsed_body
    fresh = get_sheet(prepared.character)

    unless example["after"]
      assert_equal example.dig("response", "body"), reply, name

      assert_equal before, fresh, "#{name}: a refusal changes nothing"
      return
    end

    assert_equal fresh, reply, "#{name}: the reply is what was saved"

    assert_equal example["after"].fetch("lock_version"), reply.fetch("lock_version"), "#{name}: version"

    expected, actual = [ example["after"], reply ].map { |sheet| normalize_sheet(sheet) }

    # On their own, because a missing field reads as null in the comparison below.
    assert_equal expected.keys, actual.keys, "#{name}: fields"

    changed = expected.keys.reject { |key| expected[key] == actual[key] }

    assert_equal expected.slice(*changed), actual.slice(*changed), name
  end

  # A null preview is refused the same way as the change itself.
  def assert_preview(example, prepared, before)
    name = "#{example.fetch("name")}: preview"
    process prepared.verb.downcase.to_sym, "#{prepared.path}/preview", params: prepared.body, headers: HEADERS, as: :json

    assert_response prepared.preview ? :ok : example.dig("response", "status"), name

    assert_equal prepared.preview || example.dig("response", "body"), response.parsed_body, name

    assert_equal before, get_sheet(prepared.character), "#{name} saves nothing"
  end
end
