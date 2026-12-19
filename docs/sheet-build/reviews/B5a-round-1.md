# B5a review, round 1

Reviewed `4b26b5094bdebc91b63cf9f9b00d20d491d970d0` against `feature/sheet-m1`.

## Brief against the plan

I read the brief against the plan's B5a entry, the Remarkable athlete and Skills note decisions, the fixtures table, data model gaps 5 and 11, the contract types and data-model.md's proficiency sections. Nothing the plan requires is missing or wrong.

The three choices the brief made are ones it could make:

- Taking the higher half once when Remarkable athlete and Jack of all trades both apply follows the SRD, which doesn't stack proficiency.
- Rounding a manual half down follows the SRD's general rounding rule.
- Matching manual skill rows by name is reasonable, but the brief doesn't say what happens when a catalog row for the same skill exists. See finding 1.

The brief hasn't changed since it was first committed. The Implementer and Reviewer lines are taken as given.

## Tests against the brief

Every line that describes app behavior has a test. I made 27 deliberate breakages, one at a time, in a scratch copy with its own databases. The step's tests caught 23, including every one in rounding, proficiency bands, overrides, rank handling, half ranks and the tools mapping. The four survivors are in finding 2.

## Code and real-app findings

1. **should-fix. A manual row hides the catalog row for the same skill or save.** data-model.md lets a manual row sit beside a catalog row. `skill_training` and `saving_throws` use `index_by`, so the last row loaded replaces the other, and the query sets no order. Reproduced on the seeded characters:
   - Thorn's Perception is proficient at +4. Adding a manual "Perception" at `half` drops it to `half` and +2, and the passive score follows it.
   - Alarra's Medicine is overridden to +9. Adding a manual "medicine" at `proficient` drops it to +7, with no override.
   - Thorn's Strength save with an override of 12 drops to +7 after adding a manual Strength save.

   No seed has such a pair and no endpoint writes these rows yet, so nobody can hit this in milestone 1. It will matter once proficiencies can be edited. Choose a rule and test it. I suggest the strongest effective rank, which is how data-model.md combines several origins, and keeping an override from either row. [Skill rows](../../../backend/app/services/sheet_abilities.rb#L96), [save rows](../../../backend/app/services/sheet_abilities.rb#L28)

2. **should-fix. The tests don't cover the catalog filters or multi-word skill names.** Each of these changes left the step's tests passing:
   - Reading skills from every source. A homebrew skill would then become a nineteenth row. With the current code the list stays at 18, which I checked by adding one.
   - Including retired skills.
   - Accepting a feature from any source that has the key `jack-of-all-trades` or `remarkable-athlete`.
   - Returning "Sleight Of Hand" instead of "Sleight of hand". Only Stealth's name is asserted.

   The code is right in all four cases. B7's golden test will catch the last one. Adding a homebrew skill to the standard skills test, and asserting one multi-word name, would cover the two likeliest. [Standard skills test](../../../backend/test/services/sheet_abilities_test.rb#L39)

### Tried for real

I ran `db:seed` into a scratch database, removed afterwards, and compared `SheetAbilities` with the contracts. Abilities, proficiency bonus, saves, all 18 skills, the skills note and passives are equal to the JSON for Brenna, Alarra, Thorn and Vesper.

Kethra has a proficiency bonus of +2, with null modifiers, saves and passives. Vesper's Thieves' tools are `tool` in both the saved row and the catalog, with expertise. No imported proficiency is in the `other` category any more.

Nothing calls the service yet, so there is no screen or endpoint to try.

## Checks, scope and handoff

- `bin/check-step B5a` passed scope, frontend and backend, including 172 Rails tests with 1,090 assertions. Accessibility was skipped because no frontend files changed.
- Every changed path is inside the brief's allowed list. The check counted 140 lines against the estimate of about 145.
- The handoff matches the diff, and I reproduced its passive scores, its Vesper and Kethra results, and its test counts. It doesn't mention finding 1.
- No screen or component changed, so no Android screenshots apply.

## Differences from the frames

`docs/sheet-build/comparison/B5a/` doesn't exist and the step changes no frames, so there is nothing to compare.

Open must-fix findings: 0
