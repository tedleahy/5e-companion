require "test_helper"

class SheetConditionsTest < ActiveSupport::TestCase
  setup do
    @character = characters(:one)
    srd = ContentSource.create!(name: "SRD 5.1", source_type: "official", reference_key: SrdImporter::SOURCE_KEY)
    @poisoned = Condition.create!(content_source: srd, external_key: "poisoned", name: "Poisoned")
  end

  test "a custom condition never joins a standard one by its name" do
    # Mudge's seeded row has this key, and becomes custom if its condition is deleted.
    custom = add("Poisoned", effect_key: "poisoned")
    add("Venom", condition: @poisoned)
    add("Poisoned", condition: @poisoned)
    entries = conditions

    assert_equal [ custom.id.to_s, "poisoned" ], entries.pluck(:key)

    assert_equal [ "Poisoned", "Poisoned" ], entries.pluck(:name)

    assert_equal [ 1, 2 ], entries.pluck(:instances)
  end

  test "a homebrew condition keeps a generated key, even when its own matches the SRD's" do
    owner = User.create!(email: "homebrew@example.test", password: "a-password")
    homebrew = Condition.create!(content_source: owner.homebrew_source, external_key: "poisoned", name: "Ash lung")
    effect = add("Ash lung", condition: homebrew)

    assert_equal [ [ effect.id.to_s, "Ash lung" ] ], conditions.map { |entry| entry.values_at(:key, :name) }
  end

  test "custom conditions with the same name share an entry and keep their own ids" do
    effects = [ add("Cursed"), add(" cursed ") ]
    # Postgres returns a changed row last, so the order has to come from the reader.
    effects.first.update!(notes: "From the hag")
    entry = conditions.sole

    assert_equal effects.first.id.to_s, entry[:key]

    assert_equal effects.map { |effect| effect.id.to_s }, entry[:effects].pluck(:id)
  end

  test "an effect that isn't a condition stays out of the list" do
    add("Blessed", source_kind: "external", source_name: "Tamsin")
    bear = { content_type: "monster", source_key: SrdImporter::SOURCE_KEY, external_key: "brown-bear", name: "Brown bear" }
    add("Wild shape", state: { form_monster: bear, current_form_hit_points: 21, maximum_form_hit_points: 34 })

    # The fixture character is concentrating on Hex, which was added by hand.
    assert_equal [ "Hex" ], @character.character_effects.where(is_concentration: true).pluck(:name)

    assert_empty conditions
  end

  test "each effect says what applied it" do
    own = { source_kind: "character", source_character: @character }
    # Only the last three say what applied them, even when a name was saved for the others.
    add("Player", condition: @poisoned, source_name: "Brenna")
    add("Zero", condition: @poisoned, expiry_triggers: [ "hit_points_regained" ], source_name: "Brenna", **own)
    # Only the automatic Unconscious ends on healing. Another effect of the character's own is not it.
    add("Own potion", condition: @poisoned, source_name: "Bad potion", **own)
    add("Ally", condition: @poisoned, expiry_triggers: [ "hit_points_regained" ],
      source_kind: "character", source_character: characters(:two), source_name: "Sleep")
    add("Unrecorded", condition: @poisoned, source_kind: "external")
    expected = [
      [ "player", nil ],
      [ "zero_hit_points", nil ],
      [ "other", "Bad potion" ],
      [ "other", "Sleep" ],
      [ "other", nil ],
    ]

    assert_equal expected, conditions.sole[:effects].map { |effect| effect.values_at(:source, :source_name) }
  end

  test "each effect says when it ends" do
    ends = {
      { expiry_triggers: [] } => [ "by_hand", nil ],
      # The triggers are a set, so their order means nothing.
      { expiry_triggers: %w[short_rest long_rest] } => [ "any_rest", nil ],
      { expiry_triggers: %w[long_rest short_rest] } => [ "any_rest", nil ],
      { expiry_triggers: %w[long_rest] } => [ "long_rest", nil ],
      { expiry_triggers: %w[short_rest] } => [ "automatic", nil ],
      { expiry_triggers: %w[hit_points_regained] } => [ "automatic", nil ],
      { expiry_triggers: %w[concentration_end], source_instance_key: "cast" } => [ "automatic", nil ],
      { remaining_rounds: 2, rounds_tick_on: "end_of_target_turn" } => [ "rounds", 2 ],
      # Hold person: ten rounds, or less if its caster loses concentration.
      { remaining_rounds: 10, rounds_tick_on: "end_of_target_turn", expiry_triggers: %w[concentration_end],
        source_instance_key: "hold", } => [ "rounds", 10 ],
    }
    ends.each_key { |duration| add("Poisoned", condition: @poisoned, **duration) }

    assert_equal ends.values, conditions.sole[:effects].map { |effect| effect[:ends].values_at(:kind, :rounds) }
  end

  test "a character loaded for the sheet needs no more queries to read conditions" do
    add("Venom", condition: @poisoned)
    character = Character.with_sheet_rows.find(@character.id)

    assert_no_queries { assert_equal "poisoned", SheetConditions.new(character).conditions.sole[:key] }
  end

  test "finding one effect doesn't read the others' conditions from the catalog" do
    add("Venom", condition: @poisoned)
    own = add("Slowed")
    @character.reload.character_effects.load

    assert_no_queries { assert_equal [ own, "player" ], SheetConditions.new(@character).find(own.id.to_s) }
  end

  private

  def add(name, **attributes)
    @character.character_effects.create!(effect_key: SecureRandom.uuid, name: name, **attributes)
  end

  def conditions = SheetConditions.new(@character.reload).conditions
end
