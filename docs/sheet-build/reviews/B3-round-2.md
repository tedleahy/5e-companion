# B3 review, round 2

Reviewed `sheet-m1/B3-srd-importer` against round 1 at `f5faca11b905609517be6c2b3b5d19c6e67daeef`.

## Must-fix findings

1. **Closed. Language names in the proper-noun list capitalized ordinary words.** The fix removes the single-word language names from `PROPER_NAMES` and keeps Deep Speech. I reran `bin/rails srd:import` against the seeded development database and listed every name with a capital after its first letter, as in round 1. What's left are the intended ones: CR, Dark One, the ability abbreviations after "Saving throw:", and Deep Speech. Half-orc, Lightfoot halfling, Conjure celestial, Clothes, common and all 14 giant strength belts and potions are now sentence case. All 16 language rows keep their capitals, and so does every language reference in class, race, subrace, trait and feature data. The new test checks Giant, a Common reference, Half-orc, Conjure celestial, Clothes, common and a giant strength belt.

## Did the fixes break anything

No. `bin/check-step B3` passed scope, frontend and backend: 150 Rails tests with 901 assertions, plus seed replant, RuboCop, gem audit and Brakeman. The reimport kept Fireball's id at 122 and the same revision hash. The fix changed only the proper-noun list and added one test.

Running `srd_importer_test.rb` by itself straight after `bin/check-step` fails while loading fixtures. That's because the check's seed replant leaves homebrew sources in the test database. The full suite resets the database first and passes, and this happened before the fix too. It isn't a step finding.

## Still open for the plan owner

Under the fix prompt, the builder was to leave these to you, since none of them only deletes code:

- **should-fix 2.** `magic-items/potion-of-resistance-fire`'s image path is still stored as a reference that points at nothing.
- **should-fix 3.** A trait whose reverse `races` list names a missing race still aborts the import.
- **question 4.** Should Aid keep its hit point maximum values under a key of their own?
- **question 5.** Should another source's spell on an official class or subclass list survive a reimport?

## Differences from the frames

`docs/sheet-build/comparison/B3/` doesn't exist and the step changes no frames, so there is nothing to compare.

Open must-fix findings: 0
