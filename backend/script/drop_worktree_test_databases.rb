require "active_support/configuration_file"
require "pg"
require_relative "../config/worktree_test_database"

worktree_path = ARGV.fetch(0)
exit if File.exist?(worktree_path) || File.symlink?(worktree_path)

# Use the default test server even if the closing shell had its own DATABASE_URL.
config_path = File.expand_path("../config/database.yml", __dir__)
config = ActiveSupport::ConfigurationFile.parse(config_path).fetch("test")
database = WorktreeTestDatabase.name(worktree_path)
PG.connect(host: config.fetch("host"), port: config.fetch("port"),
  user: config.fetch("username"), password: config.fetch("password"), dbname: "postgres") do |connection|
  pattern = "^#{database}(_[0-9]+)?$"
  connection.exec_params("SELECT datname FROM pg_database WHERE datname ~ $1", [ pattern ]).each do |row|
    break if File.exist?(worktree_path) || File.symlink?(worktree_path)

    quoted_name = connection.quote_ident(row.fetch("datname"))
    connection.exec("DROP DATABASE IF EXISTS #{quoted_name}")
  end
end
