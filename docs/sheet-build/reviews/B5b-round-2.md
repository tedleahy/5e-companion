# B5b review, round 2

Checked the fixes at `04142320b43cf79c8212e77c789dd2f22f174031` against the round-one review commit `c7bc3f62e3a388f40aaedc22e7eb0d0107a729f8`.

## Round-one findings

- **Finding 1, must-fix, closed. Monk armour and missing Wisdom.** The updated tests pass with the fix. Allowing Monk Unarmored Defense while wearing armour fails the AC rule table. Removing the missing-Wisdom guard raises the same `TypeError` as before and fails the new sparse Monk case. [AC rule tests](../../../backend/test/services/sheet_combat_stats_test.rb#L124)
- **Finding 2, must-fix, closed. Strength minimum in medium armour.** The new table cases require 20 feet for a human and 15 for an SRD dwarf with Strength 12 wearing medium armour that requires 13. Restricting the penalty to heavy armour now fails the table. [Strength-minimum rule tests](../../../backend/test/services/sheet_combat_stats_test.rb#L354)
- **Finding 3, must-fix, closed. Multiclass Monk walking speed.** The new Monk 2 / Fighter 4 case requires 40 feet. Using total level now fails the table with 45 feet. [Monk movement rule tests](../../../backend/test/services/sheet_combat_stats_test.rb#L455)
- **Finding 5, must-fix, closed. Heavy armour without stored AC.** I repeated the original reproduction in a scratch seed database. With the armour equipped, Strength 12 and official Fast Movement active, Alarra's speed was 20 feet. Calculated AC was `nil`, and the saved AC override still supplied 19 when present. Restoring the old filter made both the new speed and AC tests fail. [Equipment classification](../../../backend/app/services/sheet_combat_stats.rb#L84) · [Speed rule tests](../../../backend/test/services/sheet_combat_stats_test.rb#L446)

The round-one **should-fix** findings 4 and 6 remain for the plan owner.

## Regression checks

All six combat-stat service tests passed before I reintroduced each of the five failures in isolation. The four fully seeded sheets still matched their contract JSON for AC, initiative and speed. The three sparse sheets still returned their saved effective ACs and `nil` calculated values. I also checked that partial heavy armour in a pack or unequipped restores Fast Movement and that missing Strength leaves speed unknown while wearing it. I found no regression in the changed behaviour.

`bin/check-step B5b` passed scope, frontend and backend, including 849 frontend tests and 182 Rails tests with 1,124 assertions. Accessibility was skipped because there were no frontend changes.

## Differences from the frames

`docs/sheet-build/comparison/B5b/` is absent, and B5b has no entries in `docs/sheet-build/frames.json`.

Open must-fix findings: 0
