# B5b review, round 1

Reviewed `f67fb26f0084fc747e1fe834c8ef0436bc8d7a68` against `origin/feature/sheet-m1`.

## Brief against the plan

The brief covers the B5b rule tables and the `Character#effective_armor_class` fallback. Its `DerivedValue` fields match the contract, including gap 4's decision to defer initiative overrides. The fixture and sparse-sheet expectations match the plan. The brief leaves out no B5b plan requirement I could identify and makes no choice that needs the plan owner's decision. It has had no changes since `ced8177`. I took the Implementer and Reviewer lines as given.

## Tests against the brief

Items 1, 3, 4 and 5 have rule tests for their required behaviour. Items 2, 6 and 7 have the gaps below. I ran five deliberate changes individually against all six combat-stat service tests in a scratch test database. All five changes passed. I then ran the inputs below against the original and modified implementations to check each outcome.

1. **must-fix. Item 2 leaves two Monk AC cases untested.** The worn-armour table case includes the Barbarian and Draconic formulas and omits the Monk formula. The tests passed when I allowed Monk Unarmored Defense in armour. A Monk with Dexterity 16, Wisdom 18 and leather armour then got AC 17 instead of 14. They also passed when I removed the guard for missing Wisdom. An unarmoured Monk with Dexterity 16 and no Wisdom score then raised `TypeError` instead of returning AC 13. Both failures were reproduced with the deliberate changes. [AC rule tests](../../../backend/test/services/sheet_combat_stats_test.rb#L100)
2. **must-fix. Item 6 has no Strength-minimum test for armour outside the heavy category.** The current code reduces a human's speed from 30 to 20 feet and an SRD dwarf's from 25 to 15 feet when they have Strength 12 and wear medium armour with `str_minimum: 13`. Restricting the penalty to heavy armour passed the tests and reproduced speeds of 30 and 25 on those inputs. The Dwarf exception applies only to heavy armour. [Strength-minimum test](../../../backend/test/services/sheet_combat_stats_test.rb#L290)
3. **must-fix. Item 7 has no multiclass case that distinguishes Monk level from total level.** Every eligible case has only a Monk class row. Using total level passed all the tests and reproduced a speed of 45 feet for an unarmoured human Monk 2 / Fighter 4. The built code gives the required 40 feet. [Monk movement tests](../../../backend/test/services/sheet_combat_stats_test.rb#L391)
4. **should-fix. The two-shield case gives both shields the same bonus.** Taking the first shield passed the test. With Dexterity 14 and equipped shields worth +2 and +3 in that order, the change gave AC 14. The built code gives AC 15, which follows the brief's choice to take the highest single shield bonus. Reproduced with the deliberate change. [Shield test](../../../backend/test/services/sheet_combat_stats_test.rb#L41)

## Code and real-app findings

5. **must-fix. Worn armour with no stored AC is invisible to movement rules.** `equipped_armor_equipment` admits an item only when it has an integer AC base. Both the Strength penalty and Fast Movement then use that filtered list to decide whether armour is worn. In a scratch database I replaced Alarra's chain mail with an equipped homebrew catalog row categorised as heavy armour, with `str_minimum: 13` and its `armor_class` data absent. Rails saved the row. At Strength 12 with the official Fast Movement feature linked, her 30-foot base became 40 feet. The structured heavy category disables Fast Movement and the known Strength minimum reduces her speed to 20. This case needs a calculation test. [Equipment filter](../../../backend/app/services/sheet_combat_stats.rb#L83) · [Speed calculation](../../../backend/app/services/sheet_combat_stats.rb#L109)
6. **should-fix. A stored AC override still loads and calculates gear and features.** Calling `effective_armor_class` on a freshly loaded Alarra returned the saved 19 and issued 18 association queries with the SQL query cache disabled. I reproduced one item query, four equipment queries, one character-feature query, six feature queries and six source queries. The model helper can return the stored override directly. The sheet calculation still needs both values for its `DerivedValue`. [Model helper](../../../backend/app/models/character.rb#L40)

### Tried for real

I ran `db:seed` in a scratch database and removed it afterwards. The AC, initiative and speed hashes for Brenna, Alarra, Thorn and Vesper exactly matched their four contract fixtures. Kethra, Mudge and Orik had effective ACs of 18, 15 and 14 from their stored overrides, with null calculated AC, initiative and speed.

I reproduced all three handoff changes. Clearing Alarra's override gave effective AC 18. Lowering her Strength to 12 gave a speed of 20 feet. Lowering Thorn's Strength to 10 kept his speed at 25 feet in chain mail.

## Checks, scope and handoff

- `bin/check-step B5b` passed scope, frontend and backend. Frontend ran 849 tests across 73 suites. Rails ran 182 tests with 1,124 assertions. Accessibility was skipped because the diff has no frontend changes.
- All six changed paths are allowed. The size check counted 176 added lines against the estimate of about 125.
- The handoff matches the diff's deliverables and the seeded results. Its preload caveat also applies to characters with an override, as shown in finding 6. The Strength-minimum check can also apply to non-heavy armour with a catalog minimum, as shown in finding 2.
- No screen or component appearance changed, so Android screenshots did not apply.

## Differences from the frames

`docs/sheet-build/comparison/B5b/` is absent, and B5b has no entries in `docs/sheet-build/frames.json`.

Open must-fix findings: 4
