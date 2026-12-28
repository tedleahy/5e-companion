require "support/sheet_examples"

# Sends the shared write examples to the API and checks each reply. For request tests, with
# db/seeds.rb loaded first.
module WriteAssertions
  include SheetExamples

  HEADERS = { "Authorization" => "Bearer dev-character-list-token" }.freeze

  # The parts of an expected sheet the reader can't answer with yet. Remove this, and its one use, once
  # 3.1d reads conditions in the contract's shape. 3.2b, 3.3c and 3.3d need them checked.
  UNREAD_KEYS = %w[conditions].freeze

  # Checks the status, version and whole sheet each example promises, against both the reply and a
  # fresh read. It doesn't look at an example's `preview`.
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

    expected, actual = [ example["after"], reply ].map { |sheet| normalize_sheet(sheet.except(*UNREAD_KEYS)) }

    # On their own, because a missing field reads as null in the comparison below.
    assert_equal expected.keys, actual.keys, "#{name}: fields"

    changed = expected.keys.reject { |key| expected[key] == actual[key] }

    assert_equal expected.slice(*changed), actual.slice(*changed), name
  end
end
