require "digest"

module WorktreeTestDatabase
  # @param worktree_path [String] - The canonical checkout path, captured before removal for cleanup.
  # @return [String] - The base test database name before Rails adds a worker number.
  def self.name(worktree_path = File.realpath("../..", __dir__))
    # Hash the whole path and leave room below PostgreSQL's 63-byte limit for "_<worker>".
    "5e_companion_test_#{Digest::SHA256.hexdigest(worktree_path)[0, 32]}"
  end
end
