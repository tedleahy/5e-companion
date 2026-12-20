# F5 review, round 2

Reviewed `78a0dfe8507e406638201e2f698e102ff383f859` against the round-one review commit, `d8330746e5baf429bc1a1b42c578a2395010574b`. Only `play/index.test.tsx` and `docs/sheet-build/handoffs/F5.md` changed; the brief and app code did not change.

## Findings from round 1

1. **question, for plan owner.** Single `spell_slots` level in `SlotGrid` vs an ordinary row as in Mudge's mockup. The builder agrees Mudge's frame uses a single row and left it for the plan owner. [Handoff](../handoffs/F5.md#L58)
2. **must-fix, closed. Resource pip and pool counts in `PlayTab` (criterion 3).** Brenna's test now asserts every `adjustable` control's `aria-label` and `aria-valuetext`, and the sparse-sheet test asserts Lay on hands's `12/15` count (with `current !== maximum`). Rerunning the round-one `current={0}` mutation in an isolated Jest transform now fails both tests (`2 failed, 6 passed`). [PlayTab tests](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L71-L81), [sparse test](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L171)
3. **must-fix, closed. Empty Actions block (criterion 2).** The empty-block test now sets both `resources: []` and `actions: []` and expects only `Attacks`. Rerunning the round-one mutation removing `actions.length > 0 &&` now fails that test (`1 failed, 7 passed`). [Empty-block test](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L184-L189)
4. **must-fix, closed. "Tap a box to spend" on a mixed pool + pip sheet (criterion 4).** The new test prepends Lay on hands (`12/15`) to Thorn's resources and asserts `"Tap a box to spend"` is on screen. Rerunning the round-one `resources.every(...)` mutation now fails that test (`1 failed, 7 passed`). [Mixed-hint test](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L176-L182)
5. **should-fix, for plan owner.** Remaining unimplemented tabs in `TAB_CONTENT` left unchecked in Jest; the builder notes F6–F9 will fill them in. [Handoff](../handoffs/F5.md#L59)

## New findings from the fixes

6. **should-fix. Duplicate React key warning in the mixed-hint test.** `sparseSheet()` spreads `thorn.resources[0]` without replacing `id`, so prepending `layOnHands` to `thorn.resources` gives two siblings `key="thorn-res-second-wind"` and logs a React duplicate-key `console.error` during `jest`. Giving `layOnHands` its own `id` removes the warning. Reproduced running `npx jest src/screens/character-sheet/play/index.test.tsx`. [sparseSheet](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L35-L42), [mixed-hint test](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L176-L182)

## Regression checks

- `npm run check:quick` (format, lint, typecheck, spell, routes) and `npx jest src/screens/character-sheet/play/index.test.tsx` (8/8 tests) passed; finish checks reported scope, frontend, and accessibility passed (243 lines added, no backend changes).
- All three isolated round-one Jest mutations failed against the updated suite.
- `docs/sheet-build/comparison/F5/commit` (`78a0dfe8507e406638201e2f698e102ff383f859`) matches `HEAD`, and the comparison captures are unchanged from round 1 (no app code changed).

## Differences from the frames

- **Frame 1 (`1-app.png` vs `1-mockup.png`):**
  - The Resources and Attacks blocks sit 0.5 points lower (Resources top 320.5 vs 320.0 pt, bottom 642.5 vs 642.0 pt, Attacks top 656.0 vs 655.5 pt), carried over from the header plate and tab bar.
  - Text baselines inside Resources and Attacks rows sit ~1–2 points differently from the HTML mockup.
  - Header plate and tab bar differences carried from F2/F4: `13`/`AC`, stat rail captions, header marks (`Concentrating: Hex`, `Inspired`, `+ Condition`), and tab icons/labels sit ~1–2 points lower.
  - Below the 812-point comparison viewport (seen in the full-height capture), Eldritch blast's damage type reads `force` instead of `force, each beam` (previously accepted in F3).
- **Frame 7 (`7-app.png` vs `7-mockup.png`):**
  - The Resources and Attacks blocks sit 0.5 points lower (Resources top 320.5 vs 320.0 pt, bottom 628.5 vs 628.0 pt, Attacks top 642.0 vs 641.5 pt), with ~1–2-point text baseline shifts across Resources, `SlotGrid` labels (`1st`–`4th`) and Attacks.
  - Header plate and tab bar differences carried from F2/F4: `19`/`AC`, stat rail captions, `+ Condition`, and tab icons/labels sit ~1–2 points lower.
- **Frames 2, 62 and `d41`:** mockup-only in `comparison/F5/` (no app capture to compare).

Open must-fix findings: 0
