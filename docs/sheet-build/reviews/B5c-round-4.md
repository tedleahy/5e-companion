## Questions for you

None.

## Review summary

Round 1's eight must-fix findings and the Portent should-fix are closed. The owner resolved the maximum question, and round 3 confirmed the fix for round 2's ring recovery regression. Round 4 verified both round 3 fixes for feature ordering and finite counts of 9,999. All four seeded resource lists still match their fixtures.

Open must-fix and should-fix findings — None.

## Round 3 findings

1. **must-fix, closed.** With Ki empowered strikes, Second wind and Ki in that order on Kethra, Second wind now precedes Ki. Adding Barbarian Indomitable might ahead of the four class features left the resources in the correct order of Mystic arcanum, Bardic inspiration, Indomitable and Wild shape.
2. **must-fix, closed.** Mudge's level-9,999 Rogue returned 9,999 hit dice with `unlimited: false`. On the same character, level-20 Barbarian Rage returned a null maximum with `unlimited: true`. Player overrides of 0 and 9,999 both gave the specified finite maximum and cleared the flag.

## Regression checks

I ran the matcher against the imported SRD features with distinct saved names to isolate catalog matching. All previously matched progression variants still matched, including all four Mystic arcanum levels. The only matches removed were Ki empowered strikes, Indomitable might and four Channel divinity options. Preserve life, Sacred weapon, Turn the unholy and Turn undead spend the shared pool. The pool's position belongs to the underlying Channel divinity feature, which still matches for the Paladin and all three Cleric use counts.

I restored each old method from `3688c85` separately in memory. The new ordering test failed for both classes with the old matcher. The extended unlimited test failed on the Rogue row with the old maximum check. With the fixes restored, all 10 resource tests passed with 13 assertions.

I rolled back the seeded changes. Resource output for every seeded character matched the previous revision. Brenna, Alarra, Thorn and Vesper also matched their normalized resource fixtures, with the additional `unlimited` field checked separately as false.

The handoff matches the changes and all changes fall within the allowed paths. I used the supplied full check on `078fdd6` because `32a9a83` only updated the handoff's counts. Scope, frontend and backend passed. There are no comparison frames.

Open must-fix findings: 0
