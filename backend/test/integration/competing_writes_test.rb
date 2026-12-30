require "test_helper"

class CompetingWritesTest < ActionDispatch::IntegrationTest
  # Each request needs a connection of its own, or neither would wait for the other.
  self.use_transactional_tests = false

  HEADERS = { "Authorization" => "Bearer dev-character-list-token" }.freeze

  setup { capture_io { load Rails.root.join("db/seeds.rb") } }

  # Nothing rolls the seeds back, and other tests expect an empty catalog. Fixtures reload by themselves.
  teardown do
    connection = ActiveRecord::Base.connection
    connection.truncate_tables(*connection.tables - %w[schema_migrations ar_internal_metadata])
  end

  test "of two overlapping requests with the same version, one is saved and the other is stale" do
    character = Character.find_by!(name: "Thorn Grimsby")
    path = "/api/v1/characters/#{character.id}"
    version, replies = compete(character, [ "From the phone", "From the tablet" ]) do |browser, notes, lock_version|
      browser.patch "#{path}/notes", params: { lock_version: lock_version, notes: notes }, headers: HEADERS, as: :json
      { sent: notes }
    end

    assert_equal [ 200, 409 ], replies.pluck(:status)

    assert_equal({ "error" => { "code" => "stale_version" } }, replies.last[:body])

    get path, headers: HEADERS

    assert_equal replies.first[:body], response.parsed_body

    assert_equal replies.first[:sent], response.parsed_body.fetch("notes")

    assert_equal version + 1, response.parsed_body.fetch("lock_version")
  end

  test "of two overlapping money spends with the same version, only one spends" do
    character = Character.find_by!(name: "Brenna Duskhollow")
    path = "/api/v1/characters/#{character.id}"
    version, replies = compete(character, [ 60, 60 ]) do |browser, amount, lock_version|
      browser.post "#{path}/money",
        params: { lock_version: lock_version, kind: "spend", coin: "gold", amount: amount },
        headers: HEADERS, as: :json
    end

    assert_equal [ 200, 409 ], replies.pluck(:status)

    assert_equal({ "error" => { "code" => "stale_version" } }, replies.last[:body])

    get path, headers: HEADERS

    assert_equal replies.first[:body], response.parsed_body

    assert_equal 52, response.parsed_body.dig("money", "gold")

    assert_equal version + 1, response.parsed_body.fetch("lock_version")
  end

  test "a reply is read before another request can change the character" do
    character = Character.find_by!(name: "Thorn Grimsby")
    statements = []
    record = ->(event) { statements << event.payload[:sql] }
    ActiveSupport::Notifications.subscribed(record, "sql.active_record") do
      patch "/api/v1/characters/#{character.id}/notes",
        params: { lock_version: character.lock_version, notes: "The bridge is out." },
        headers: HEADERS, as: :json
    end

    assert_response :ok

    # The commit lets go of the character. Anything read after it could be someone else's change.
    assert_equal "COMMIT", statements.last
  end

  private

  # Holds the character's row so both requests start before either can finish.
  def compete(character, inputs)
    # Also loads the routes. Rails does that on the first request here, and two at once would race to.
    get "/api/v1/characters/#{character.id}", headers: HEADERS
    version = response.parsed_body.fetch("lock_version")
    requests = []

    character.with_lock do
      requests = inputs.map do |input|
        browser = open_session
        Thread.new do
          extra = yield(browser, input, version)
          reply = { status: browser.response.status, body: browser.response.parsed_body }
          extra.is_a?(Hash) ? reply.merge(extra) : reply
        end
      end
      wait_for_blocked_requests(inputs.length)
    end
    [ version, requests.map(&:value).sort_by { |reply| reply[:status] } ]
  end

  def wait_for_blocked_requests(count)
    connection = ActiveRecord::Base.connection
    deadline = 10.seconds.from_now
    loop do
      # Postgres keeps one snapshot of its activity per transaction unless it's cleared.
      connection.execute("SELECT pg_stat_clear_snapshot()")
      blocked = connection.select_value(<<~SQL)
        SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'
      SQL
      return if blocked == count

      flunk "#{blocked} of #{count} requests are waiting for the character" if deadline.past?
      sleep 0.02
    end
  end
end
