require "test_helper"
require "open3"
require "tmpdir"
require_relative "../../config/worktree_test_database"

class DropWorktreeTestDatabasesTest < ActiveSupport::TestCase
  test "drops the removed worktree's base and workers and preserves other databases" do
    config = ActiveRecord::Base.connection_db_config.configuration_hash
    PG.connect(host: config[:host], port: config[:port], user: config[:username],
      password: config[:password], dbname: "postgres") do |connection|
      Dir.mktmpdir do |scratch|
        created = []
        scratch = File.realpath(scratch)
        worktree = File.join(scratch, "worktree")
        Dir.mkdir(worktree)
        base = WorktreeTestDatabase.name(worktree)
        worker = "#{base}_12"
        lookalike = "#{worker}_backup"
        other = WorktreeTestDatabase.name(scratch)
        names = [ base, worker, lookalike, other ]

        names.each do |name|
          connection.exec("CREATE DATABASE #{connection.quote_ident(name)}")
          created << name
        end

        run_cleanup(connection, worktree)
        assert_equal names, existing_databases(connection, names)

        Dir.rmdir(worktree)
        run_cleanup(connection, worktree)
        assert_equal [ lookalike, other ], existing_databases(connection, names)
      ensure
        created.each do |name|
          connection.exec("DROP DATABASE IF EXISTS #{connection.quote_ident(name)}")
        end
      end
    end
  end

  private

  def run_cleanup(connection, worktree)
    # Point the script at the test server even when Rails got its settings from DATABASE_URL.
    env = {
      "DATABASE_URL" => nil,
      "POSTGRES_HOST" => connection.host,
      "POSTGRES_PORT" => connection.port.to_s,
      "POSTGRES_USER" => connection.user,
      "POSTGRES_PASSWORD" => connection.pass,
    }
    script = Rails.root.join("script/drop_worktree_test_databases.rb").to_s
    output, status = Open3.capture2e(env, RbConfig.ruby, script, worktree)
    assert status.success?, output
  end

  def existing_databases(connection, names)
    names & connection.exec("SELECT datname FROM pg_database").column_values(0)
  end
end
