require "test_helper"

class CharacterWriteTest < ActiveSupport::TestCase
  setup do
    @character = characters(:one)
    @resource = character_resources(:one)
  end

  test "a change to the character, a row it owns or both adds one version" do
    assert_versions_added(1) { write { |character| character.notes = "The bridge is out." } }

    assert_versions_added(1) { write { |character, rows| rows.save(spend_one(character)) } }

    assert_versions_added(1) do
      write do |character, rows|
        character.notes = "The bridge is back."
        rows.save(spend_one(character))
        rows.save(character.character_resources.new(key: "ring", name: "Ring", current: 1, reset_on: "dawn"))
      end
    end

    assert_equal "The bridge is back.", @character.reload.notes

    assert_equal 0, @resource.reload.current
  end

  test "removing a row adds one version" do
    assert_versions_added(1) { write { |character, rows| rows.destroy(character.character_effects.sole) } }

    assert_empty @character.character_effects.reload
  end

  test "a write that changes nothing adds no version" do
    assert_versions_added(0) do
      write do |character, rows|
        character.notes = nil
        rows.save(character.character_resources.sole)
      end
    end
  end

  test "a stale write is refused before its change runs" do
    # Another request changes the row, so the character here still has the old version in memory.
    Character.find(@character.id).touch

    assert_versions_added(0) do
      assert_raises(ActiveRecord::StaleObjectError) do
        CharacterWrite.call(@character, 0) { flunk "The change ran." }
      end
    end
  end

  test "a write that fails partway leaves every row and the version as they were" do
    assert_versions_added(0) do
      assert_raises(CharacterWrite::Invalid) do
        write do |character, rows|
          character.update!(notes: "Half done.")
          rows.save(spend_one(character))
          rows.destroy(character.character_effects.sole)
          raise CharacterWrite::Invalid, "Only one use left."
        end
      end
    end

    assert_nil @character.reload.notes

    assert_equal 2, @resource.reload.current

    assert_equal 1, @character.character_effects.count
  end

  test "a write leaves a level-up draft's base version alone" do
    assert_versions_added(1) { write { |character, rows| rows.save(spend_one(character)) } }

    assert_equal 0, character_drafts(:one).reload.base_character_lock_version
  end

  private

  # Writes with the version the database has now.
  def write(&change)
    character = Character.find(@character.id)
    CharacterWrite.call(character, character.lock_version, &change)
  end

  def spend_one(character)
    character.character_resources.sole.tap { |resource| resource.current -= 1 }
  end

  def assert_versions_added(count, &block)
    assert_difference(-> { Character.find(@character.id).lock_version }, count, &block)
  end
end
