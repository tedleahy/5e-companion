# Step B1 review, round 1

Reviewed `0ee6392` against `feature/sheet-m1`.

The schema and models do what the brief asks in everything I tried. The four must-fix findings are all
missing tests: behavior the brief names can break with the whole suite still green.

## Brief against the plan

The brief covers every character table in the plan's backend scope, `cast_at_level`, and validation of
each JSONB payload. Leaving CharacterGrantSuppressions and the catalog foreign keys to later steps
matches the plan.

Commit `e9d1378` changed the brief to switch Rails to a SQL schema dump. That corrects a real mistake.
`docs/data-model.md` requires deleting a source detail to clear only the narrower ID, and the original
brief allowed only `schema.rb`, which can't record that. The delete trigger can't be recorded there
either.

Line 10 says the seeded list "still shows" Brenna's concentration. The list API has never sent
effects, so only the stored row can be checked. The seed test does that.

1. **question. Is PostgreSQL 18's client an acceptable prerequisite for every checkout?** With
   `psql` off the PATH, `bin/rails db:prepare` on an empty database stops with `failed to execute:
   psql` (reproduced). `bin/setup` and `bin/check-step`'s backend check both run that command. I see no
   way to keep the Ruby dump without changing the data model, so I'd accept it. The README documents
   it, but the brief records it as the builder's choice, not yours.

## Tests against the brief

I broke the code or `structure.sql` one change at a time in a scratch copy and ran the full Rails suite
each time. The unmodified copy passed all 107 tests. Each change listed under findings 2 to 5 also
left all 107 passing. The current code handles these cases correctly.

2. **must-fix. No test covers the values inside a grant's `contribution` (line 5).** The test only tries
   an undocumented key. These loosened rules all pass:
   - a proficiency `rank` of any string, such as `"bogus"`
   - an item `quantity` of 0 or less
   - repeated or null spell `roles`
   - a resource `rule_key` of any type

   [Test](../../../backend/test/models/character_tables_test.rb#L284)

3. **must-fix. Effect source and concentration rules are only partly tested (line 9).**
   - Removing the column list from the item or feature `ON DELETE SET NULL` key passes. Deleting that
     item or feature would then clear the effect's source character too, which is the failure the SQL
     dump was adopted to prevent. Only the spell key is tested. The feature case deletes the whole
     character, so the trigger handles it.
   - Letting a concentration anchor have any `source_kind` passes.
   - Letting an anchor name another character as its source passes.

   [Test](../../../backend/test/models/character_tables_test.rb#L407)

4. **must-fix. Deleting a character through Rails with nested items has no test (line 10).** The test
   calls `delete`, which skips the model's associations. Changing `character_items` from `:delete_all`
   to `:destroy`, like its neighbors, passes the suite. `Character#destroy!` then fails with
   `PG::RestrictViolation` when a backpack has contents (reproduced).
   [Test](../../../backend/test/models/character_tables_test.rb#L464) ·
   [Association](../../../backend/app/models/character.rb)

5. **must-fix. Other rules the brief names have no test that fails when they break.** Each of these passes:
   - line 1: dropping `lawful_evil` from the alignment check
   - line 2: an `armor_class` override of any type, and dropping `ideals` and `bonds` from the profile
     keys
   - line 4: a known form that refers to something other than a monster
   - line 6: no vocabulary check on `spellcasting_ability`, and a database `cast_at_level` of 0
   - line 8: a `hit_die` of any type
   - line 9: exhaustion level 0, and negative Wild Shape hit points

The suite did catch a missing source on a generated grant, a missing fixed slot check, loose speed and
profile values, a spell key that clears the actor, a class key that doesn't cascade, a missing delete
trigger, and an expiry trigger without its instance key.

## Findings from the code

6. **should-fix. The committed `structure.sql` doesn't match what Rails writes.** `b5e9198` removed its
   last blank line. Running `db:prepare` on a database at the previous schema version puts it back and
   leaves the file modified (reproduced). After B1 merges, the first `bin/setup` against an older
   development database will do that. In a frontend step, `bin/check-step` would then report the file as
   outside the allowed paths. Commit the file as Rails writes it.
   [Dump](../../../backend/db/structure.sql#L1360)

7. **should-fix. Reseeding fails if Brenna is concentrating on something else.** The seed sets Hex as an
   anchor without clearing another one. I gave her a newer anchor, and `db:seed` stopped with
   `PG::UniqueViolation` on `character_effects_one_concentration`. Nothing in the app writes effects yet,
   so this starts to matter when sheet writes land.
   [Seed](../../../backend/db/seeds/character_list.rb#L179)

8. **should-fix. Deleting several characters at once can fail inside one transaction.** If Vesper has an
   effect from Brenna's spell, and both were created in the current transaction, `User#delete` and
   `Character.delete_all` raise `PG::ForeignKeyViolation` (reproduced). The trigger updates an effect
   whose own character has already gone. Committed rows delete correctly, and so does `User#destroy`, so
   the likely victim is a later Rails test.
   [Trigger](../../../backend/db/migrate/20261216090700_expand_character_effects.rb#L65)

9. **should-fix. Four new indexes are redundant.** Proficiencies, languages, spells and items each index
   `character_id` alone and also have a composite index that starts with it. The data model says to skip
   the single one in that case, and the older migrations do so with `index: false`.

10. **should-fix. The symbol-key handling in the payload checks can go.** Rails turns assigned JSON keys
    into strings before validation, so the `stringify_keys` calls on payloads and the `key.to_s` aren't
    needed. All 107 tests pass without them.
    [Payload checks](../../../backend/app/models/concerns/character_payloads.rb#L25)

11. **should-fix. The lock that stops simultaneous container moves has no test.** Removing it passes the
    suite. With it, I ran two opposing moves at once, and one was accepted and the other rejected.
    [Lock](../../../backend/app/models/character_item.rb#L31)

## Scope, handoff and checks

Every changed file is inside the final brief's allowed paths. `bin/check-step B1` passed scope, frontend
and backend, with 107 Rails tests and 477 assertions, as the handoff says. Accessibility was skipped
because there are no frontend changes. Of the 1,937 lines counted, 1,360 are the generated dump, so the
written code is under the estimate of 800.

The handoff matches the diff, with one omission. `psql` and `pg_dump` were linked into `~/.local/bin` at
16:43 on 16 December, during the build. The handoff says setup uses these tools but not that they were
added to this machine.

I tried these on scratch databases in the step's own PostgreSQL container:

- **Migration:** I seeded the old schema, added a second concentration flag for Brenna, and migrated. All
  row counts stayed the same, the newer flag became the anchor, and Hex stayed as an ordinary effect.
  Rolling back all eight migrations and running them again worked.
- **Seeds and API:** A fresh database seeded twice. The list endpoint returned the six demo characters,
  Vesper's Wizard and Rogue in order, and Kethra's draft, without Orik.
- **Deletes:** Deleting a source character, item or class kept the other character's effect. Destroying a
  character removed its nested items.
- **Rejections:** The database or Rails rejected links to another character's class or container,
  container cycles, a second anchor, and wrong types, nulls and unknown keys in overrides.

One of my probes ran against the main development database on port 5432 by mistake. It added one test user
and then failed. I deleted that user, and the two seeded users and seven characters are still there.
Its schema wasn't changed.

## Differences from the frames

None to compare. B1 has no screens and no comparison folder.

Open must-fix findings: 4
