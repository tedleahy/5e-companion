# F5 review, round 4

Reviewed `df1261edd0331e62c6e62b33f3e04928939cc1d2` against `25627d9`, covering commits `816198c`, `da73c18` and `df1261e` (skipping the two merged workflow test files).

## Questions for you

None.

## Review summary

Checked F5 across four rounds:

- **Rounds 1–2:** Reviewed the Play tab, `SlotGrid`, shell fixes (`scrollPaddingTop` and `sheet-bottom-inset`), Chromium full-height/keyboard trials and Android 1×/2× screenshots. Three `must-fix` test gaps (resource counts, empty `Actions`, mixed hint) were closed in round 2; one `should-fix` duplicate React key warning was opened.
- **Round 3:** Verified the milestone merge (`?tab=` alongside `TAB_CONTENT`), single spell-slot level as an ordinary row (closing round 1's `question`), empty tab stubs and non-Play tab tests (closing round 1's `should-fix`), and the duplicate-key fix (closing round 2's `should-fix`).
- **Round 4:** Checked unknown (`2/?`) and unlimited (`∞`) resource maximums across `/component-library` (Chromium 390/1440 wide and Android 1×/2×), stand-in API sheets in Chromium (including real accessibility-tree inspection and `pageChecks.violations()`), `ResourceUses` extraction, `SlotGrid` one-column fallback, hint logic, Criterion 5 tests (verified with four isolated Jest mutations) and step size. No new issues found.

**Open must-fix findings:** None.

**Open should-fix findings:** None.

**Scope and handoff:** All changed files stay inside `docs/sheet-build/briefs/F5.md`'s allowed paths. `docs/sheet-build/handoffs/F5.md` matches the changes (its `Checks` line reports `883 tests` from before the workflow-file merge added 6 tests to `check-step.test.js` / `step-next.test.js`, making 889 on `df1261e`).

## Round 4 checks

1. **Both displays in Chromium (phone and desktop, plus stand-in API sheets).**
   - `/component-library` under `No known maximum` at 390 × 812 and 1440 × 900: `Spell slots` renders `− 2/? +` cleanly aligned with `Lay on hands` above it, and `Rage` renders a bold structural `∞` with no buttons and no overflow.
   - Stand-in API sheets at 390 wide (and 360 wide for the unknown-slot grid):
     - Unknown-maximum sheet (`Lucky coin`, `current: 2, maximum: null`): shows `− 2/? +`, omits `Tap a box to spend`, 0 `pageChecks.violations()`.
     - Unlimited sheet (`Rage`, `current: 6, maximum: null, unlimited: true`): shows `∞` with no buttons, omits `Tap a box to spend`, 0 `pageChecks.violations()`.
     - Multi-level slot sheets (Alarra's four levels with `1st` unknown, and with both `1st` and `2nd` unknown): drops to one full-width column (`w: 338` at 390, `w: 308` at 360), keeps `Tap a box to spend` because `3rd`/`4th` still show pips, and reports 0 hit-area or overlap violations even with two stacked `− 2/? +` rows.
2. **Android screenshots at 1× and 2×.** Took and inspected [No known maximum 1×](../../../frontend/shots/android/component-library-no-known-maximum-1x.png) and [No known maximum 2×](../../../frontend/shots/android/component-library-no-known-maximum-2x.png) through the shared lock. At 1× both rows sit cleanly beside their labels; at 2× `− 2/? +` and `∞` stack cleanly beneath their labels with no text splitting, clipping or leaving the card.
3. **Screen reader output (Chromium AX tree and tests).** Inspected Chromium's `Accessibility.getFullAXTree` on `/component-library` (phone and desktop) and on the stand-in API sheets:
   - Unknown maximum exposes `Spell slots` / `Lucky coin`, its summary, `button "Spend 1 from ..."`, `StaticText "2 left, maximum unknown"` once (with `2/?` absent from the tree), and `button "Restore 1 to ..."`.
   - Unlimited exposes `Rage`, `At level 20, long rest`, and `StaticText "Unlimited"` once (with `∞` absent and no buttons).
   - `resource-row.test.tsx` covers both native (`aria-label`) and web (`aria-hidden` + `VisuallyHidden`).
4. **Existing resources after extracting `ResourceUses`.** Diffing `resource-row.tsx` against `resource-uses.tsx` confirms `Pool`, `Step` and their styles moved verbatim, and `current` is never treated as falsy. Verified in Chromium with a `zero-left` sheet (`Five pips` `0/5`, `Lay on hands` `0/15`, `Unknown zero` `0/?`): all three render and announce accurately (`0 left, maximum unknown` on `Unknown zero`, 0 violations).
5. **Slot grid columns.** `SlotGrid` uses one column when `!slots.every(({ maximum }) => hasPips(maximum))` and stays two equal columns (`x: 26, w: 162` and `x: 202, w: 162` at 390 wide) on Alarra's normal four-level fixture.
6. **"Tap a box to spend" hint.** `Resources` uses `resources.some(({ maximum }) => hasPips(maximum))`. Verified absent on unknown-only and unlimited-only sheets and present whenever any resource has pips.
7. **Brief, docs and tests.** `docs/sheet-build/briefs/F5.md` criterion 5, `docs/character-sheet-plan.md`, `docs/design-system.html` and `frontend/src/api/character-sheet.ts` record the 20 December decision accurately. All targeted suites pass (`resource-row.test.tsx`, `play/index.test.tsx`, `play/slot-grid.test.tsx`, `component-library.test.tsx`, `sheet-contract.test.js` — 30/30), no existing test was dropped or weakened (all test diffs are purely additive), and four isolated Jest mutations (`no-unlimited-branch`, `wrong-spoken-unknown`, `slotgrid-no-onecol`, `play-forgets-unlimited`) each fail their expected tests.
8. **Size (476 raw added lines vs ~200 brief estimate).** About 65 of the +133 lines in `resource-uses.tsx` were moved out of `resource-row.tsx` (`-65` deletions), so net non-test additions across the branch are 392 lines across 17 files—grown from 243 at round 1 by the plan owner's post-review additions (single-level row, 4 parallel tab stubs, and unknown/unlimited maximums across the contract, 4 fixtures, component library, `ResourceUses` and `SlotGrid`). Within F5's allowed paths, no file has dead code or duplicated logic worth collapsing. The one cross-file duplication is `Spoken` in `frontend/src/components/sheet-blocks/resource-uses.tsx` repeating the web-hidden-text / native-`aria-label` pattern from `number-tiles.tsx` and `level-block.tsx`, which are outside F5's allowed paths and could share a helper in a later cleanup step.

## Scope, handoff and comparison commit

- All 31 changed files on the branch stay within the brief's allowed paths.
- The handoff matches the changes (with the minor pre-merge `883` vs post-merge `889` test count note above).
- `docs/sheet-build/comparison/F5/commit` (`df1261edd0331e62c6e62b33f3e04928939cc1d2`) matches `HEAD`.

## Differences from the frames

Measured on the retaken comparison captures at `df1261edd0331e62c6e62b33f3e04928939cc1d2` (pixel-identical to rounds 1–3):

- **Frame 1 (`1-app.png` vs `1-mockup.png`):**
  - The Resources and Attacks blocks sit 0.5 points lower (Resources top 320.5 vs 320.0 pt, bottom 642.5 vs 642.0 pt, Attacks top 656.0 vs 655.5 pt), carried over from the header plate and tab bar.
  - Text baselines inside Resources and Attacks rows sit ~1–2 points differently from the HTML mockup.
  - Header plate and tab bar differences carried from F2/F4: `13`/`AC`, stat rail captions, header marks (`Concentrating: Hex`, `Inspired`, `+ Condition`), and tab icons/labels sit ~1–2 points lower.
  - Below the 812-point comparison viewport, Eldritch blast's damage type reads `force` instead of `force, each beam` (previously accepted in F3).
- **Frame 7 (`7-app.png` vs `7-mockup.png`):**
  - The Resources and Attacks blocks sit 0.5 points lower (Resources top 320.5 vs 320.0 pt, bottom 628.5 vs 628.0 pt, Attacks top 642.0 vs 641.5 pt), with ~1–2-point text baseline shifts across Resources, `SlotGrid` labels (`1st`–`4th`) and Attacks.
  - Header plate and tab bar differences carried from F2/F4: `19`/`AC`, stat rail captions, `+ Condition`, and tab icons/labels sit ~1–2 points lower.
- **Frames 2, 62 and `d41`:** mockup-only in `comparison/F5/` (no app capture to compare).

Open must-fix findings: 0
