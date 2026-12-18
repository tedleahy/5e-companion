require "test_helper"
require_relative "../../config/worktree_test_database"

class WorktreeTestDatabaseTest < ActiveSupport::TestCase
  test "the entire worktree path determines a stable name with room for a worker suffix" do
    path_prefix = "/tmp/#{'long-worktree-name-' * 6}"
    first = WorktreeTestDatabase.name("#{path_prefix}a")
    second = WorktreeTestDatabase.name("#{path_prefix}b")

    assert_equal first, WorktreeTestDatabase.name("#{path_prefix}a")

    assert_not_equal first, second

    assert_operator "#{first}_2147483647".bytesize, :<=, 63
  end
end
