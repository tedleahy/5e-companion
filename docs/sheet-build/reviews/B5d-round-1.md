# B5d review, round 1

Checked `e3e56c2` on `sheet-m1/B5d-required-scores-and-manual-actions` against `origin/feature/sheet-m1`.

## Questions for you

None.

## Review summary

I checked the brief against the plan, the tests against the brief, and the code. I also ran `bin/check-step B5d`, upgraded a database seeded before this step, took Android screenshots and checked frame 62 in the mockup. There are 0 must-fix findings, 0 should-fix findings and no questions.

- All six score columns are `NOT NULL` with no default. The seven seeds have scores on their first save. The upgrade migration filled in Mudge, Kethra and Orik and kept a score that a player had already entered.
- Kethra shows +1 initiative, AC 18 from her override (11 calculated) and no speed. Frame 62, the accessibility page and the component library have no missing-score strip. The other warnings still render with their buttons.
- Manual distances are whole feet, with reach and range kept apart on attack rows. Pact blade has reach 5. Other manual actions build their line from the saved numbers, such as "+7 to hit, 1d6 slashing, 5 ft, Once per turn".
- Two small edits fall outside the allowed paths, in `docs/character-sheet-plan.md` and a test comment. Both remove stale text that said a character could lack scores. Neither collides with F8 or F9.

Must-fix: None.

Should-fix: None.

**Changed after this review, at the plan owner's request.** Each seed character now lives in one YAML file. This step's score move had left each full sheet's scores in `backend/db/seeds/character_list.rb` and the rest in its YAML. All seven characters now have a file in `backend/db/seeds/` whose `list` block holds what the list shows. `character_list.rb` keeps only the accounts, the demo token and Kethra's draft. Reseeding gives the same rows as before, on the existing development database and on a fresh one. **No other model has reviewed this change.** The plan owner is reviewing it.

## The brief against the plan

The brief covers the plan's B5d section and the "Ability scores" and "Manual action numbers" decisions:

- **Scores:** `NOT NULL` with no default, scores for Mudge, Kethra and Orik, data-model.md updated, the null-score cases dropped from B5a to B6a, and `missing_ability_scores` removed with its strip from the API types, the sparse frame, the contract test, the shell's tests and the accessibility pages.
- **Manual actions:** `reach`, `range_normal` and `range_long` replace `range` in the validation, data-model.md, Pact blade's seed and the attack table. Other manual actions build their line from the saved numbers, followed by the player's text. Neither response shape changes.

The brief's choices are ones the plan left open and that have an obvious default: class-appropriate scores for the three list-only seeds, filling in only missing scores on upgrade, nonnegative whole feet, and requiring a normal range for a long range. The plan didn't give Kethra's Dexterity, so choosing 12 to get +1 initiative was the builder's call.

Changes since the first commit: one line, `backend/db/schema.rb` became `backend/db/structure.sql` in the allowed paths. This repository dumps SQL, so the change corrects a real mistake. It doesn't fit the brief to the code.

## Tests against the brief

Each app-behavior line under "Must be true" has a test that fails when the behavior breaks:

1. Required scores: `character_tables_test.rb` checks every column has no default and rejects null. The seed tests save all seven characters, which the constraint would reject without scores, and the reseed test checks that none has a missing score.
2. Kethra's +1 initiative, AC 18 with 11 calculated, and unknown speed are in `character_sheet_seeds_test.rb`. The contract test checks frame 62 has no strip and only Speed is unset. The shell test and component library test still check the two remaining warnings and their buttons.
3. `character_tables_test.rb` rejects text, fractions, negative feet and a long range with no normal range. `sheet_attacks_test.rb` checks a 5 ft range is not reach and that reach 15 and range 20/60 survive together. The contract-table test checks Pact blade's reach 5 through `brenna.json`.
4. `sheet_actions_test.rb` checks "+7 to hit, 1d6 slashing, 5 ft, Once per turn" and "DC 14, 20/60 ft".

I made five deliberate changes, one at a time, and ran the four backend test files against each. Every change failed at least one test, and the files are back as they were:

- Accepting a long range without a normal range.
- Using `range_normal` as reach when an attack has no reach.
- Dropping the long range from a manual action's line.
- Accepting negative feet.
- Making initiative unknown with no half-proficiency feature.

## The code

`bin/check-step B5d` passed: frontend (79 suites, 915 tests), accessibility (0 violations on 29 pages at 4 widths), backend CI (227 runs, 1,437 assertions). The scope warning lists the two files below.

### Tried for real

- **Upgrade.** I seeded a scratch database from `origin/feature/sheet-m1` and gave Mudge a Strength of 13. Then I ran this branch's migration. Mudge kept 13 and got the rest of his seed scores. Kethra and Orik got all six of theirs, the four full sheets were unchanged, and no character had a missing score. Kethra returned +1 initiative, AC `{ value: 18, calculated: 11, override: 18 }` and nil speed.
- **Before reseeding,** Brenna's Pact blade still holds the old `range: "5 ft"` text, so it shows no reach and the row fails validation if saved again. Reseeding fixes it, as the handoff says. Only development databases are affected, and the brief leaves converting old text out of this step.
- **After reseeding,** Pact blade had reach 5 and no range. On Brenna I added a bonus action with +7, 1d6 slashing, reach 5 and "Once per turn", and it read "+7 to hit, 1d6 slashing, 5 ft, Once per turn". An action with 1d4 and a 10 ft range read "1d4, 10 ft". An attack with reach 5 and range 20/60 kept both. Creating an action with only `range_long: 60`, or with `reach: "5"`, failed validation. I dropped the scratch database afterwards.
- **Android,** component library at 1x and 2x text. I checked Kethra Ironsong's plate and WarningStrip. The +1, the speed dash and both remaining strips fit inside their shapes. At 2x the header shortens her name to "Kethra Ironso…", which it did before this step.

One thing I noticed that isn't a finding: on a manual action that isn't an attack, reach 10 and range 10 both read "10 ft". The plan's example, "+7 to hit, 1d6 slashing, 5 ft", writes reach as a bare distance, so the code follows it. The attack table shows the difference as "Melee, 5 ft".

### Files outside the allowed paths

- `docs/character-sheet-plan.md` takes "missing ability scores" out of the list of rules warnings, and changes the sparse-sheet example from "Initiative not set" to "Speed not set". Both now match the plan's decision that every character has all six scores. This is justified.
- `frontend/src/screens/character-sheet/play/index.test.tsx` changes one comment that said frame 62 had no scores. This is justified.
- Neither file is changed by the active F8 or F9 branches, so neither collides.

### Handoff against the diff

The handoff matches the diff. It doesn't say that the four full sheets' scores moved from their YAML seeds into `backend/db/seeds/character_list.rb`. The move was needed because that file saves them first, and their values are unchanged.

After this review, at the plan owner's request, each character's seed data moved into one YAML file, so the four full sheets are no longer split across two files. The handoff describes the change.

## Differences from the frames

`docs/sheet-build/comparison/B5d/commit` is `e3e56c2`, the branch head. Frame 62 has only a mockup shot, because the step redrew it in the mockup, so there's no app shot to compare. The mockup shows +1 initiative, a dash for speed and no strip, as the brief says.

Open must-fix findings: 0
