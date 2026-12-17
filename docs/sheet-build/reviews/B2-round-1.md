# Step B2 review, round 1

Reviewed `88b3021` against `feature/sheet-m1`.

The schema, trigger, models and migrations do what the plan and brief ask in everything I tried,
including upgrading from the milestone schema, rolling back all five migrations, and destroying
accounts with nested homebrew hierarchies. All four must-fix findings are test gaps where required
behavior can break while the whole suite still passes.

## Brief against the plan

The brief matches milestone 1's backend scope in `docs/character-sheet-build-plan.html` and the
corresponding sections of `docs/data-model.md`: `ContentSources` with one private homebrew source
per user, the eleven catalog tables in scope, the five membership tables, nullable `summary` on
Features, Traits, Spells and Equipment (gap 6), `attacks_after_casting` on Spells (attack-table
selection rule), and the ten character-to-catalog foreign keys. Leaving Backgrounds, Conditions,
Monsters, `ContentSourceShares`, parent cycle checks and SRD field validation to later steps
matches the plan.

Both changes to the brief since `fd28e94` fix real mistakes rather than fitting the brief to the
code:

- Commit `9706776` corrected the catalog table count from ten to eleven.
- Commit `5769be6` added `backend/test/models/character_tables_test.rb` to allowed paths and noted
  that B1's character table tests now use actual catalog rows, because adding the catalog foreign
  keys rejected B1's placeholder integer IDs.

The open choices in the brief (`CatalogClass` model name, default source named `Homebrew`,
account-deletion trigger preserving `ON DELETE RESTRICT` for direct source/parent deletes and
cross-source dependents, common JSONB object validation in B2) are reasonable and do not need the
plan owner.

## Tests against the brief

The current code handles every case below correctly, so each finding is a missing or too-narrow
test.

1. **must-fix. Deleting an account through Rails (`User#destroy!`) with owned homebrew rows has no
   test (line 6).** The account-deletion test calls `@owner.delete`, which bypasses ActiveRecord's
   `dependent:` callbacks, and `UserTest` only calls `user.destroy` on a fixture user with no
   homebrew source. `User` intentionally leaves `has_one :homebrew_source` without a `dependent:`
   option (unlike `characters`, `sessions` and `character_drafts` right above it) so `DELETE FROM
   users` fires the `BEFORE DELETE` trigger before PostgreSQL cascades to `content_sources`. Adding
   `dependent: :destroy` to `has_one :homebrew_source` leaves all 126 tests passing, yet
   `user.destroy!` on an account owning any homebrew row then fails with `PG::RestrictViolation`
   (reproduced with a `User` subclass declaring `dependent: :destroy`).
   [Test](../../../backend/test/models/catalog_character_links_test.rb#L80) ·
   [Association](../../../backend/app/models/user.rb#L12)

2. **must-fix. Two documented catalog associations (`CatalogClass#features` and `Race#subraces`) have
   no test (line 3).** `docs/data-model.md` specifies `features: has many Features` on Classes and
   `subraces: has many Subraces` on Races, and the test creates both a class feature (`surge`) and
   a subrace (`hill-dwarf`), yet neither `catalog_class.features` nor `race.subraces` is ever read.
   `CatalogClass#features` requires a non-default `foreign_key: :class_id`; dropping that option
   (or removing either association) leaves all 126 tests passing, while calling
   `catalog_class.features` raises `PG::UndefinedColumn` (reproduced).
   [Test](../../../backend/test/models/catalog_record_test.rb#L122) ·
   [CatalogClass](../../../backend/app/models/catalog_class.rb#L8) ·
   [Race](../../../backend/app/models/race.rb#L5)

3. **must-fix. `ON DELETE RESTRICT` on `features.class_id` and `subclasses.class_id` are not tested
   independently (line 3).** The restriction test attaches both `subclass` (`subclasses.class_id`)
   and `surge` (`features.class_id`) to the same `catalog_class`. When `catalog_class.delete` runs,
   PostgreSQL fails on whichever foreign key it checks first, so changing either foreign key from
   `on_delete: :restrict` to `:cascade` or `:nullify` still leaves all 126 tests passing. Test each
   foreign key on a class that has only that dependent.
   [Test](../../../backend/test/models/catalog_record_test.rb#L122)

4. **must-fix. Lower range bounds and most documented vocabulary values have no test (line 3).**
   - `Feature.level` (`1..20`) only rejects `21`, never `0`. Changing `features_level_range` to
     `level BETWEEN 0 AND 20` or `level <= 20` passes the suite.
   - `Spell.level` (`0..9`) only rejects `10`, never `-1`. Changing `spells_level_range` to
     `level <= 9` passes the suite.
   - Most allowed values in the checked vocabularies are never inserted in any test: `Race.size`
     omits `tiny`, `large`, `huge` and `gargantuan`; `Equipment.rarity` omits `common`, `uncommon`,
     `very_rare`, `legendary`, `artifact` and `varies`; `Proficiency.category` omits
     `saving_throw`, `armor` and `other`; `Proficiency.ability` omits `str`, `dex`, `con` and
     `cha`. Dropping or misspelling any of them in the check constraint passes all 126 tests.
   [Test](../../../backend/test/models/catalog_record_test.rb#L89)

5. **should-fix. The retirement test never asserts that an active row appears in `.active`
   (line 2).** The test only checks `assert_not_includes Race.active, race` after retiring `race`.
   A broken `active` scope that hides unretired rows too (for example `where("retired_at > ?",
   Time.current)` or `none`) would still pass. Asserting `assert_includes Race.active, race` before
   retiring closes that gap.
   [Test](../../../backend/test/models/catalog_record_test.rb#L54)

## Findings from the code

No defects found in the migrations, trigger, models or `structure.sql`.

I reviewed the account-deletion trigger's deletion order (`features` -> `subclasses` -> `classes`,
`traits` -> `subraces` -> `races`, `spells`, `proficiencies` -> `equipment` ->
`equipment_categories`) and checked every incoming foreign key. Self-referencing `ON DELETE
RESTRICT` hierarchies on `features` and `traits` delete cleanly in one statement regardless of row
creation order or heap movement because PostgreSQL evaluates `RESTRICT` at statement end, and the
`FOR UPDATE` lock on `content_sources` prevents concurrent inserts into the source being deleted.

## Scope, handoff and checks

Every changed file is inside the final brief's allowed paths. `bin/check-step B2` passed scope,
frontend (727 Jest tests) and backend (126 Rails tests, 714 assertions, RuboCop, bundler-audit,
Brakeman, seed replant), with accessibility skipped because there are no frontend changes. Of the
1,767 lines counted, 1,573 are in `backend/db/structure.sql`.

The handoff matches the diff.

I tried the work for real against scratch PostgreSQL databases (dropped afterward) and rolled-back
transactions:

- **Upgrade, rollback and dumps:** Loaded `feature/sheet-m1`'s `structure.sql` into a scratch
  database with two pre-existing users, migrated to B2 (both users received private `Homebrew`
  sources), ran `db:seed`, rolled back all five migrations, and reapplied them. Both the rolled-back
  and reapplied SQL dumps matched `feature/sheet-m1` and committed `backend/db/structure.sql` byte
  for byte. Loading `backend/db/structure.sql` into an empty database, seeding and dumping also
  matched byte for byte.
- **Seeded API and homebrew lifecycle:** `GET /api/v1/characters` with the demo bearer token
  returned 200 with the six demo characters (Vesper's Wizard 5 and Rogue 2 in order, Kethra's
  level-up draft, without Orik). Attaching a homebrew Hex spell to Brenna and Orik, retiring it
  (removed from `Spell.active` while Brenna's link still resolved it), and calling `demo.destroy!`
  removed the demo account's source and Hex while clearing Orik's `spell_id` and preserving Orik's
  saved spell name and JSONB origin label.
- **Trigger and association edge cases:** Verified `User#destroy!` and `User#delete` with three-level
  feature and trait hierarchies in both parent-first and child-first creation orders (including
  after updating a parent row to move its tuple), verified cross-source subclass dependents still
  raise `PG::RestrictViolation` on account deletion, and verified `Race.includes(:traits)`,
  `Race.preload(:traits)` and `Subrace.includes(:traits)` preserve `position` order.

## Differences from the frames

None to compare. B2 changes storage only and has no comparison folder.

Open must-fix findings: 4
