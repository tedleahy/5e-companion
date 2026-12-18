# B4 review, round 2

Checked `7862250` against round 1, looking only at the two must-fix findings and whether the fixes broke anything.

## Must-fix findings

1. **Closed. Alarra's Medicine override.** The seeded row now stores `bonus_override` 9. It is the only bonus override in the seeds, as in the fixtures. The proficiency test compares every trained skill's override with its fixture. I put the old `alarra.yml` back in a scratch copy and that test failed.

2. **Closed. List seed casing and Mudge's hit dice.** I loaded the milestone's old list seeds into a scratch database and ran this branch's seeds twice.
   - Kethra's resource reads "Lay on hands", matching frame 62, and kept its id.
   - Mudge's reads "Hit dice", resets on a long rest and kept its id.
   - Mudge has one "Sneak attack" feature, the same row that was "Sneak Attack". The list seed now finds features by name without regard to case.

   With the old list seed back, the three new tests fail. With only the feature's spelling changed and the old lookup kept, the rename test fails, so it catches the duplicate row.

## Did the fixes break anything?

No. The second seed run kept every character-owned row's id. Mudge and Kethra still have no ability scores, items or spells. `bin/check-step B4` passed scope, frontend and backend, with 162 Rails tests and 1046 assertions. Accessibility was skipped because no frontend files changed. The fixes stay inside the allowed paths, the brief hasn't changed since round 1, and the handoff describes the fixes accurately.

## Still open for the plan owner

These are from round 1, which has the details. The builder was told to leave them.

- **should-fix.** The tests miss some breakages: resource maximums, owners and slot levels, saved origins and roles, a wrong gear link, and a reseed that deletes rows the player added. The seeded values are right today.
- **should-fix.** The ring's Cure wounds path doesn't store Alarra's save DC of 15 and attack bonus of +7. Nothing in milestone 1 shows them.
- **question.** What should the Divination and Magic initiate origins point to? They name homebrew records that don't exist.
- **question.** Which category should Vesper's Thieves' tools show? The fixture says `tool` and the catalog says `other`. I recommend correcting the importer before B5a reads it.

## Differences from the frames

`docs/sheet-build/comparison/B4/` doesn't exist and the step changes no frames, so there is nothing to compare.

Open must-fix findings: 0
