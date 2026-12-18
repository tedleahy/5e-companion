# Step B2 review, round 2

Checked `7f2d737` against the round 1 findings. All four must-fix findings are fixed. Since round 1,
only `catalog_character_links_test.rb`, `catalog_record_test.rb` and the handoff changed, so the
application and schema behave as before.

I tested every regression from round 1 against the updated test files on an isolated scratch
database (altering one constraint at a time or overriding the model association in memory). The
unmodified tests passed all 13 runs and 205 assertions in the two files, and every single mutation
failed.

## Must-fix findings

- **1. Deleting an account through Rails (`User#destroy!`): fixed.** The homebrew cleanup test now
  runs both `User#delete` and `User#destroy!`. Adding `dependent: :destroy` to
  `User`'s `has_one :homebrew_source` now fails `catalog_character_links_test.rb`.
- **2. Documented catalog associations: fixed.** The test now reads `CatalogClass#features` and
  `Race#subraces`. Dropping `foreign_key: :class_id` from `CatalogClass#features` or removing
  `Race#subraces` now fails `catalog_record_test.rb`.
- **3. Independent `ON DELETE RESTRICT` checks on `classes`: fixed.** The test now deletes two
  separate classes — one with only a leaf `Subclass` and one with only a leaf `Feature`. Changing
  either `features.class_id` or `subclasses.class_id` from `ON DELETE RESTRICT` to `ON DELETE
  CASCADE` now fails `catalog_record_test.rb`.
- **4. Lower range bounds and documented vocabularies: fixed.** The test now rejects `Feature.level`
  `0` and `Spell.level` `-1`, and inserts every documented value for `Race.size`,
  `Equipment.rarity`, `Proficiency.category` and `Proficiency.ability`. Loosening
  `features_level_range` to `0..20`, loosening `spells_level_range` to `<= 9`, or dropping
  `gargantuan`, `very_rare`, `saving_throw` or `cha` now fails `catalog_record_test.rb`.

## Did the fixes break anything?

No. `bin/check-step B2` passed scope, frontend (727 Jest tests) and backend (130 Rails tests, 763
assertions, RuboCop, bundler-audit, Brakeman and seed replant). Accessibility was skipped because
there are no frontend changes.

## Still open for the plan owner

- **5. should-fix.** The retirement test still checks only `assert_not_includes Race.active, race`
  after retiring `race` and never asserts that an unretired row is included in `Race.active`.
  [Test](../../../backend/test/models/catalog_record_test.rb#L54)

## Differences from the frames

None to compare. B2 changes storage only and has no comparison folder.

Open must-fix findings: 0
