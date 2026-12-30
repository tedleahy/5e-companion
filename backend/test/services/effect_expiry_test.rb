require "test_helper"
require "support/sheet_examples"

class EffectExpiryTest < ActiveSupport::TestCase
  include SheetExamples

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @hex = @brenna.character_effects.sole
  end

  test "ending concentration ends only what the spell put on this character" do
    cast = { source_instance_key: @hex.source_instance_key }
    add("Hexed", expiry_triggers: %w[concentration_end], **cast)
    kept = [
      add("Hex"),
      add("Hex", expiry_triggers: %w[concentration_end], source_instance_key: "another cast"),
      add("Burning", expiry_triggers: %w[source_end], **cast),
      add("Hexed", character: Character.find_by!(name: "Thorn Grimsby"), expiry_triggers: %w[concentration_end], **cast),
    ]

    assert_versions_added(1) { write { |expiry, rows| expiry.end_effects(rows, [ @hex ]) } }

    assert_equal kept, CharacterEffect.where(id: [ @hex, *kept ]).order(:id)

    assert_equal kept.first(3), effects
  end

  test "ending something a spell caused leaves the concentration and its other effects active" do
    hexed, cursed = %w[Hexed Cursed].map do |name|
      add(name, expiry_triggers: %w[concentration_end], source_instance_key: @hex.source_instance_key)
    end

    write { |expiry, rows| expiry.end_effects(rows, [ hexed ]) }

    assert_equal [ @hex, cursed ], effects
  end

  test "a write that fails later keeps the concentration, its linked effect and the version" do
    hexed = add("Hexed", expiry_triggers: %w[concentration_end], source_instance_key: @hex.source_instance_key)

    assert_versions_added(0) do
      assert_raises(CharacterWrite::Invalid) do
        write do |expiry, rows|
          expiry.end_effects(rows, [ @hex ])
          raise CharacterWrite::Invalid, "Too late."
        end
      end
    end

    assert_equal [ @hex, hexed ], effects
  end

  test "a rest ends what lists it, and a preview names the same effects without ending them" do
    ends = SheetConditions::END_TRIGGERS.transform_values { |triggers| add("Cursed", expiry_triggers: triggers) }
    # Not a choice the player has, but a spell or item can store it. A long rest doesn't count as a short one.
    short_only = add("Blinded", expiry_triggers: %w[short_rest])
    hexed = add("Hexed", expiry_triggers: %w[concentration_end], source_instance_key: @hex.source_instance_key)
    due = {
      "short_rest" => [ ends["any_rest"], short_only ],
      "long_rest" => [ @hex, ends["any_rest"], ends["long_rest"], hexed ],
    }
    all = effects

    due.each do |rest, expected|
      assert_versions_added(0) { assert_equal expected, EffectExpiry.new(@brenna).due_on(rest).sort_by(&:id) }

      assert_equal all, effects

      ActiveRecord::Base.transaction(requires_new: true) do
        assert_versions_added(1) { write { |expiry, rows| expiry.end_effects(rows, expiry.due_on(rest)) } }

        assert_equal all - expected, effects
        raise ActiveRecord::Rollback
      end
    end
  end

  test "healing above 0, alone or on a short rest, ends the automatic Unconscious and keeps the player's own" do
    unconscious = Condition.find_by!(external_key: "unconscious")
    own = add("Unconscious", condition: unconscious)
    automatic = add("Unconscious", condition: unconscious, source_kind: "character", source_character: @brenna,
      expiry_triggers: %w[hit_points_regained])
    poisoned = add("Poisoned", expiry_triggers: SheetConditions::END_TRIGGERS["any_rest"])

    assert_equal [ automatic ], EffectExpiry.new(@brenna).due_on("hit_points_regained")

    healing_rest = %w[short_rest hit_points_regained]
    assert_equal [ automatic, poisoned ], EffectExpiry.new(@brenna).due_on(*healing_rest)

    write { |expiry, rows| expiry.end_effects(rows, expiry.due_on(*healing_rest)) }

    assert_equal [ @hex, own ], effects
  end

  test "gaining a condition ends concentration and what the spell caused only when the app says so" do
    spell = [ @hex, add("Hexed", expiry_triggers: %w[concentration_end], source_instance_key: @hex.source_instance_key) ]
    # Shares the SRD's key, so it would be a second "stunned" below if it ended anything.
    Condition.create!(content_source: @brenna.user.homebrew_source, external_key: "stunned", name: "Stunned")
    still_active = {}
    Condition.order(:id).each do |condition|
      ActiveRecord::Base.transaction(requires_new: true) do
        write { |expiry, rows| expiry.add(rows, build(condition.name, condition: condition)) }
        still_active[condition] = effects & spell
        raise ActiveRecord::Rollback
      end
    end
    ending, others = still_active.partition { |_, left| left.empty? }.map(&:to_h)

    assert_equal CONDITIONS.select { |row| row["ends_concentration"] }.pluck("key"), ending.keys.pluck(:external_key)

    assert_equal [ spell ], others.values.uniq
  end

  # What the hit point and status requests will do for these examples, apart from their own checks.
  test "the shared examples that add or end an effect give the sheet and version they promise" do
    {
      "gaining Stunned ends concentration" => ->(expiry, rows, _) {
        expiry.add(rows, build("Stunned", condition: Condition.find_by!(external_key: "stunned"),
          remaining_rounds: 1, rounds_tick_on: "end_of_target_turn"))
      },
      "a custom condition called Stunned leaves concentration alone" => ->(expiry, rows, _) {
        expiry.add(rows, build("Stunned", expiry_triggers: SheetConditions::END_TRIGGERS["any_rest"]))
      },
      "removing one source of Poisoned keeps the other" => method(:end_named_effect),
      "ends the spell being concentrated on" => method(:end_named_effect),
      "damage to 0 ends concentration and adds Unconscious" => ->(expiry, rows, _) {
        @brenna.assign_attributes(current_hit_points: 0, temporary_hit_points: 0)
        expiry.add(rows, build("Unconscious", condition: Condition.find_by!(external_key: "unconscious"),
          source_kind: "character", source_character: @brenna, expiry_triggers: %w[hit_points_regained]))
      },
      "healing from 0 wakes the character without bringing Hex back" => ->(expiry, rows, _) {
        @brenna.current_hit_points = 4
        expiry.end_effects(rows, expiry.due_on("hit_points_regained"))
      },
    }.each do |name, change|
      example = (write_examples("status") + write_examples("hit-points")).find { |row| row["name"] == name }
      ActiveRecord::Base.transaction(requires_new: true) do
        body = prepare_example(example).body
        write { |expiry, rows| change.call(expiry, rows, body) }

        assert_equal example["after"]["lock_version"], @brenna.lock_version, name

        assert_sheet example["after"], @brenna, name
        raise ActiveRecord::Rollback
      end
    end
  end

  private

  # Runs a change as a request does, with the version the database has now.
  def write
    CharacterWrite.call(@brenna, @brenna.reload.lock_version) { |character, rows| yield EffectExpiry.new(character), rows }
  end

  def end_named_effect(expiry, rows, body)
    expiry.end_effects(rows, [ @brenna.character_effects.find(body.fetch("effect_id")) ])
  end

  def build(name, **attributes)
    CharacterEffect.new(character: @brenna, effect_key: SecureRandom.uuid, name: name, **attributes)
  end

  def add(name, **attributes) = build(name, **attributes).tap(&:save!)

  def effects = CharacterEffect.where(character: @brenna).order(:id).to_a

  def assert_versions_added(count, &block)
    assert_difference(-> { Character.find(@brenna.id).lock_version }, count, &block)
  end
end
