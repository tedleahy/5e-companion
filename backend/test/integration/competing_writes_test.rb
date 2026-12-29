require "test_helper"

class CompetingWritesTest < ActionDispatch::IntegrationTest
  # Each request needs a connection of its own, or neither would wait for the other.
  self.use_transactional_tests = false

  setup { capture_io { load Rails.root.join("db/seeds.rb") } }

  # Nothing rolls the seeds back, and other tests expect an empty catalog. Fixtures reload by themselves.
  teardown do
    connection = ActiveRecord::Base.connection
    connection.truncate_tables(*connection.tables - %w[schema_migrations ar_internal_metadata])
  end

  test "of two overlapping requests with the same version, one is saved and the other is stale" do
    character = Character.find_by!(name: "Thorn Grimsby")
    path = "/api/v1/characters/#{character.id}"
    headers = { "Authorization" => "Bearer dev-character-list-token" }
    # Also loads the routes. Rails does that on the first request here, and two at once would race to.
    get path, headers: headers
    version = response.parsed_body.fetch("lock_version")
    requests = []

    # Holding the character's row makes both requests start before either can finish.
    character.with_lock do
      requests = [ "From the phone", "From the tablet" ].map do |notes|
        browser = open_session
        Thread.new do
          browser.patch "#{path}/notes", params: { lock_version: version, notes: notes }, headers: headers, as: :json
          { status: browser.response.status, body: browser.response.parsed_body, sent: notes }
        end
      end
      wait_for_blocked_requests(2)
    end
    replies = requests.map(&:value).sort_by { |reply| reply[:status] }

    assert_equal [ 200, 409 ], replies.pluck(:status)

    assert_equal({ "error" => { "code" => "stale_version" } }, replies.last[:body])

    get path, headers: headers

    assert_equal replies.first[:body], response.parsed_body

    assert_equal replies.first[:sent], response.parsed_body.fetch("notes")

    assert_equal version + 1, response.parsed_body.fetch("lock_version")
  end

  test "of two overlapping money spends with the same version, only one spends" do
    character = Character.find_by!(name: "Brenna Duskhollow")
    path = "/api/v1/characters/#{character.id}"
    headers = { "Authorization" => "Bearer dev-character-list-token" }
    get path, headers: headers
    version = response.parsed_body.fetch("lock_version")
    requests = []

    character.with_lock do
      requests = 2.times.map do
        browser = open_session
        Thread.new do
          browser.post "#{path}/money",
            params: { lock_version: version, kind: "spend", coin: "gold", amount: 60 },
            headers: headers, as: :json
          { status: browser.response.status, body: browser.response.parsed_body }
        end
      end
      wait_for_blocked_requests(2)
    end
    replies = requests.map(&:value).sort_by { |reply| reply[:status] }

    assert_equal [ 200, 409 ], replies.pluck(:status)

    assert_equal({ "error" => { "code" => "stale_version" } }, replies.last[:body])

    get path, headers: headers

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
        headers: { "Authorization" => "Bearer dev-character-list-token" }, as: :json
    end

    assert_response :ok

    # The commit lets go of the character. Anything read after it could be someone else's change.
    assert_equal "COMMIT", statements.last
  end

  private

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
