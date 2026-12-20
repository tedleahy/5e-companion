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

## Checks
`BUNDLE_FROZEN=true bin/check-step B5d` passed. Scope warning for the two notes above.
114 lines added against 160 expected. Frontend passed (79 suites, 915 tests), accessibility
passed (0 violations, 29 pages at 4 widths), backend CI passed (227 tests, 1,437 assertions).
The separate contract run passed all 16 tests. Comparison page: docs/sheet-build/comparison/B5d/
