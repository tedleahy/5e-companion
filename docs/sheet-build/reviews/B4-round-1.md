# B4 review, round 1

Reviewed `872e7ba31901397bee3e58e640137b97ecfc54b1` against `feature/sheet-m1`.

## Brief against the plan

I read the brief against the plan's B4 entry, the milestone 1 scope, the fixtures table, the name casing and sparse sheet decisions, the rules the fixtures follow, the mockup corrections and the data model gaps, plus data-model.md's character sections. The brief left out three things:

- The fixtures table says Alarra has "a Medicine override of +9 over +7". Line 2 lists what must match the fixtures and doesn't mention it. See finding 1.
- The B4 entry asks for casing fixes, and the casing decision says "the seeds are fixed too". The brief mentions clean names only for the four full sheets. See finding 2.
- The hit dice rule says some current seeds have the wrong `reset_on`. See finding 2.

The one later change to the brief corrects a real mistake. It replaced "list AC can be null" with a note about `Character#effective_armor_class`. The list response has no armor class, which I checked in the controller, so the change doesn't fit the brief to the code.

The choice to run the importer as part of seeding is sound. The Implementer and Reviewer lines are taken as given.

## Tests against the brief

Every line has at least one test, and the tests compare against the fixtures rather than repeating the seed files. The sheet seeds aren't visible on screen or in the API yet, so I label gaps in their tests should-fix.

I ran the two seed test files against 20 deliberate breakages in a scratch copy with its own databases. They caught two: a wrong feature link and a wrong Hex level. Finding 3 lists the survivors that matter.

## Code and real-app findings

1. **must-fix. Alarra's Medicine override isn't seeded (line 2).** Her fixture has Medicine at `{"value": 9, "calculated": 7, "override": 9}`, and the plan's fixtures table names this override. The seeded row has `bonus_override` null, so the sheet will show +7 with no override badge, and B7's golden test can't pass. The proficiency test compares only name, ability and rank, so it doesn't notice. Add `bonus_override: 9` and compare the skills' overrides with the fixtures. Reproduced by reading the seeded row. [Medicine](../../../backend/db/seeds/alarra.yml#L32)

2. **must-fix. The list seeds still have the old casing and a wrong hit dice reset.** The plan gives B4 the casing fixes.
   - Kethra's resource is "Lay on Hands". Frame 62, her sparse sheet, is in milestone 1 and shows "Lay on hands".
   - Mudge has "Hit Dice" and "Sneak Attack". The later Mudge frames show "Hit dice" and "Sneak attack".
   - Mudge's hit dice are `short_rest`. The plan says hit dice are `long_rest` and that "some current seeds say short_rest". Mudge's is the only such row in the old seeds.

   "Mudge, Kethra and Orik stay as they are" is about keeping them sparse, so it doesn't rule this out. Resources are found by key, so renaming them is safe. Mudge's feature is found by name, so changing "Sneak Attack" in the seed alone would add a second row to an already seeded database. Rename the old row first, and test that. The current values are reproduced. The second row follows from the lookup, and I didn't run it. [Hit Dice](../../../backend/db/seeds/character_list.rb#L109), [Sneak Attack](../../../backend/db/seeds/character_list.rb#L113), [Lay on Hands](../../../backend/db/seeds/character_list.rb#L132), [feature lookup](../../../backend/db/seeds/character_list.rb#L175)

3. **should-fix. The tests miss plausible breakages in lines 3, 4, 6 and 7.** The seeded values are right today. Each of these changes left both test files passing:
   - Line 3, resources: Dark One's own luck loses its class, every `maximum_override` is dropped (the ring and Magic initiate have no other maximum), `slot_level` is dropped, or `hit_die` is dropped.
   - Line 3, groups: Portent's origin moves from Divination to Wizard, or Magic initiate loses its level 4.
   - Line 4: Alarra's mace links to the dagger's catalog row.
   - Line 6: Vesper's spells lose the `spellbook` role, Alarra's domain spells lose their subclass origin, or Brenna's second and third cantrips swap. The attack table uses that order.
   - Line 7: a reseed deletes items or spells the player added. The existing test for unrelated rows loads only `character_list.rb`, not the full seeds.

   B7's golden test will catch several of these, but not the line 7 ones. Comparing resource maximums and slot levels with the fixtures, and adding one unrelated item and spell to the reseed test, would cover most of it. Reproduced. [Resource test](../../../backend/test/models/character_sheet_seeds_test.rb#L60), [reseed test](../../../backend/test/models/character_sheet_seeds_test.rb#L138)

4. **should-fix. The ring's Cure wounds path has no save DC or attack bonus.** data-model.md says a path through a Ring of spell storing stores the original caster's save DC and attack bonus. Alarra's are 15 and +7. The seeded path has neither, and no ability. Nothing in milestone 1 shows them, but milestone 4's ring detail would have to ask for manual values. The plan defers only the healing modifier. Reproduced. [Ring path](../../../backend/db/seeds/character_sheet.rb#L77)

5. **question. What should the origins of Divination and Magic initiate point to?** They name `divination` and `magic-initiate` in the demo user's homebrew source, and neither record exists there. That affects two of Vesper's features, and one feature, three spells and one resource of Brenna's. data-model.md reports a missing target as unresolved, so when the `unresolved_reference` warning arrives, both sheets would get a strip that their fixtures don't have. The handoff doesn't mention this. The options are to create those records, to use `manual` origins, which need another way to keep the group and the feat's level, or to accept it until that warning is built. The Acolyte origins are also unresolved, but the background catalog will fix those. Reproduced by resolving every saved origin. [Source choice](../../../backend/db/seeds/character_sheet.rb#L112)

6. **question. Which category should Vesper's Thieves' tools show?** The fixture and the saved row say `tool`. The catalog row says `other`, because B3 maps the SRD type "Other" to `other`. data-model.md tells the API to prefer the catalog's category, so following it gives `other` and fails the golden test. B4 can't fix this in its allowed paths. I recommend correcting the category in the importer before B5a reads it. Reproduced the mismatch. [Importer mapping](../../../backend/app/services/srd_importer.rb#L347)

### Tried for real

I used a scratch database, removed afterwards. I loaded the milestone's old list seeds into it, then ran `bin/rails db:seed` from this branch. Character, class, resource and effect ids stayed the same, and the old armor class overrides went away except Alarra's 19.

I printed every stored row for the six demo characters and read them against the plan and fixtures. Apart from finding 1, the stored inputs match. Proficiencies and languages also come out in fixture order by id, which the sorted test comparison doesn't check. Brenna has 14 spell paths, Alarra 22, Thorn none and Vesper 18.

I then gave Brenna a different concentration, an item inside the backpack, a manual spell path, a feature and a resource, and added a second homebrew spell named Hex. Reseeding kept every id and all of those rows, left Bless as the concentration, and kept the Hex path on the seeded spell.

An authenticated GET to `/api/v1/characters` returned 200 with the six demo characters, one draft and no Orik.

## Checks, scope and handoff

- `bin/check-step B4` passed scope, frontend and backend, including 159 Rails tests with 1042 assertions, seed replant and Brakeman. Accessibility was skipped because no frontend files changed.
- Every changed path is inside the brief's allowed list. The check counted 548 lines against the estimate of about 520.
- The handoff matches the diff, and I reproduced its spell path counts and list response. Two gaps: it says there are no departures from the plan, which findings 1 and 2 contradict, and it doesn't say that the Divination and Magic initiate origins name homebrew records that don't exist.
- No screen or component changed, so no Android screenshots apply.

## Differences from the frames

`docs/sheet-build/comparison/B4/` doesn't exist and the step changes no frames, so there is nothing to compare.

Open must-fix findings: 2
