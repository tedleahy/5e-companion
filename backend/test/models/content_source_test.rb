require "test_helper"

class ContentSourceTest < ActiveSupport::TestCase
  test "source keys are unique and imports retain their provenance" do
    source = ContentSource.create!(name: "System Reference Document", source_type: "official",
      visibility: "public", rules_version: "2014", upstream_repository: "upstream/srd",
      upstream_revision: "c0ffee", imported_at: Time.current.change(usec: 0))
    third_party = ContentSource.create!(name: "Supplement", source_type: "third_party")

    assert_match(/\A[\da-f-]{36}\z/, source.reference_key)

    assert_not_equal source.reference_key, third_party.reference_key

    assert_nil source.owner_user

    assert_equal "private", third_party.visibility

    assert_equal %w[public 2014 upstream/srd c0ffee],
      source.reload.values_at(:visibility, :rules_version, :upstream_repository, :upstream_revision)

    assert_not_nil source.imported_at

    reject_source(ActiveRecord::RecordNotUnique, reference_key: source.reference_key)
  end

  test "the database enforces source type visibility and ownership" do
    reject_source(ActiveRecord::CheckViolation, source_type: "custom")
    reject_source(ActiveRecord::CheckViolation, visibility: "shared")
    reject_source(ActiveRecord::CheckViolation, source_type: "homebrew")
    reject_source(ActiveRecord::CheckViolation, owner_user_id: users(:one).id)
  end

  test "account creation provisions one private source inside its transaction" do
    user = nil
    User.transaction(requires_new: true) do
      user = User.create!(email: "builder@example.test", password: "a-password")
      source = user.reload.homebrew_source

      assert_equal [ "Homebrew", "homebrew", "private", user.id ],
        source.values_at(:name, :source_type, :visibility, :owner_user_id)

      reject_source(ActiveRecord::RecordNotUnique, source_type: "homebrew", owner_user_id: user.id)
      raise ActiveRecord::Rollback
    end

    assert_not ContentSource.exists?(owner_user_id: user.id)
  end

  test "the source migration provisions an existing account" do
    require Rails.root.join("db/migrate/20261217090000_create_content_sources")
    owner = users(:one)

    assert_nil owner.homebrew_source

    CreateContentSources.new.backfill_homebrew_sources

    assert_equal [ "homebrew", "private", owner.id ],
      owner.reload.homebrew_source.values_at(:source_type, :visibility, :owner_user_id)
  end

  private

  def reject_source(error, **attributes)
    assert_raises(error) do
      ContentSource.transaction(requires_new: true) do
        ContentSource.insert!({ name: "Source", source_type: "official" }.merge(attributes))
      end
    end
  end
end
