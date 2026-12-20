# Handoff: step B5d

## What changed
All seven characters have six scores on first save. PostgreSQL requires each score without
a default. Kethra shows +1 initiative and AC 18. Speed stays unknown because her race is
saved by name. Frame 62 has no warning, and milestone 1 sends none.

Manual attacks keep reach and range independently. Other actions show the saved rolls,
damage, distances and player text in the existing summary. Pact blade has 5 ft reach.

## Choices the plan left open
In Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma order, Mudge has
8/16/12/14/12/10, Kethra 16/12/14/8/10/14 and Orik 16/14/16/8/10/10. These suit their
classes. The four full sheets keep their fixture values. The migration fills only missing
scores on the three named demo rows so it cannot silently choose scores for other players.

Distances are nonnegative whole feet. Long range needs normal range because the sheet
requires it. Details use commas, with a slash between ranges, as in DC 14, 20/60 ft.

## Tried for real
Migrated a separate development database seeded before the score change. Ran the sheet
services with Rails runner for all seven characters. Kethra returned +1 initiative, AC 18
(calculated 11) and nil speed. Brenna's Pact blade returned reach 5 and no range. Added
a temporary bonus action to Brenna and got "+7 to hit, 1d6 slashing, 5 ft, Once per turn",
then rolled it back. The sheet endpoint belongs to B7.

Android fixture mode, component library at 1x and 2x text. Inspected SheetPlate,
CompactSheetPlate, WarningStrip and Kethra Ironsong. The +1, speed dash and both remaining
warning examples fit. The existing one-line header shortens long names at 2x.

## Questions for you
None.

## Departures from the mockup or the plan
None. Frame 62 changed as planned.

## Least confident about
The upgrade assumes the existing sparse rows are the three list seeds. Other incomplete
rows would need real scores before migration. Reseeding updates Pact blade. There is no
automatic conversion for arbitrary historical range prose.

Corrected the brief in its own commit to name the SQL schema dump this repository uses.
Two small edits outside the listed paths remove stale guidance from docs/character-sheet-plan.md
and a comment in frontend/src/screens/character-sheet/play/index.test.tsx. Both still
suggested that a sparse character could lack scores.

## Must-fix findings
None before review.

## Changes the plan owner asked for after review
Each seed character now lives in one YAML file in `backend/db/seeds/`. The six scores had to
move out of the four full sheets' YAML into `character_list.rb`, so each full sheet was split
across two files. Now every file starts with a `list` block holding what the character list
shows: scores, race, hit points, classes, resources, features and conditions. The four full
sheets keep their other sections below it. Mudge, Kethra and Orik have new files with only the
`list` block, and Orik's names the second account with `user: other`.

`character_list.rb` keeps the two accounts, the demo token and Kethra's level-up draft, and
reads the seven files in a fixed order so a fresh database gives the same IDs as before.
`backend/db/seeds.rb` is unchanged.

Reseeding the development database over its existing rows gave identical rows. Seeding two
fresh databases, one with the old code and one with the new, also matched, apart from UUIDs
the seeds generate at random on every run. Not reviewed by another model: the plan owner is
reviewing it on the pull request.

## Checks
`BUNDLE_FROZEN=true bin/check-step B5d` passed. Scope warning for the two notes above.
114 lines added against 160 expected. Frontend passed (79 suites, 915 tests), accessibility
passed (0 violations, 29 pages at 4 widths), backend CI passed (227 tests, 1,437 assertions).
The separate contract run passed all 16 tests. Comparison page: docs/sheet-build/comparison/B5d/

After the seed change, `BUNDLE_FROZEN=true bin/check-step B5d` passed again with the same two
files outside the allowed paths. The size is 240 lines, up from 114, because it counts the YAML
the seed characters moved into. Frontend 915 tests, accessibility 0 violations on 29 pages,
backend 227 runs and 1,437 assertions, and the seed task passed.
