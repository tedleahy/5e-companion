# F5 review, round 3

Reviewed `dfff6d9e65c8bcd21a491b687afecea24bc1f954` against the milestone merge commit `edd2752360c640b078035507ff4cea6a29ae9d4f` and round-two review.

## Post-review checks

1. **Milestone merge conflict resolution (`edd2752`).** Clean. `character-sheet/index.tsx` preserves both `parseSheetTab` and `initialTab` (`?tab=`) from `origin/feature/sheet-m1` and F5's `TAB_CONTENT` default renderer, `headerHeight`/`webScrollStyle` (`scrollPaddingTop`) and `sheet-bottom-inset`. Verified in Jest and in headless Chromium against the web export: `/characters/brenna?tab=stats|spells|gear|character` each opened on the requested tab with `scrollPaddingTop: 316px`, and both `/characters/brenna?tab=bogus` and `/characters/thorn?tab=spells` fell back to Play with Resources, Attacks and Actions. [Merge commit](../../../frontend/src/screens/character-sheet/index.tsx#L78-L135), [URL tab tests](../../../frontend/src/screens/character-sheet/index.test.tsx#L404-L436)
2. **Single spell-slot level vs two or more levels (round 1 finding 1, closed).** `Resources` uses `SlotGrid` only when `slots.length > 1`, and `resourceText` formats a lone `spell_slots` resource as `Spell slots` over `${ordinal(slot_level)} level, ${summary.toLowerCase()}`, matching frame 47 (`tpl-cond-static`). Verified in Jest and in headless Chromium at 390 wide: a Mudge-shaped sheet (Hit dice + 1st-level slots `3 of 3`) rendered `Spell slots | 1st level, long rest` as a ruled `ResourceRow` with no `slot-grid` and spinbutton `aria-label="Spell slots"`, `aria-valuetext="3 of 3 left"`; a two-level sheet rendered `slot-grid` with `1st` and `2nd` (`1st-level slots`, `2nd-level slots`). [Resources](../../../frontend/src/screens/character-sheet/play/index.tsx#L36-L67), [single-level test](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L123-L142)
3. **Play kept out of the other tabs and forward-compatible with F6–F9 (round 1 finding 5, closed).** `TAB_CONTENT` maps `stats`, `spells`, `gear` and `character` to empty stub components in their own folders, and `character-sheet/index.test.tsx` checks all four tabs for the absence of Play's three block headings (`Resources`, `Attacks`, `Actions`). Verified with isolated Jest transforms: mapping `spells: PlayTab` in `TAB_CONTENT` fails `keeps Play's blocks out of the spells tab` (`1 failed, 33 passed`), while returning `<Block title="Abilities" />` from `StatsTab` still passes all 34 shell tests. [TAB_CONTENT](../../../frontend/src/screens/character-sheet/index.tsx#L85-L91), [other-tab test](../../../frontend/src/screens/character-sheet/index.test.tsx#L588-L602)
4. **Duplicate React key warning (round 2 finding 6, closed).** `sparseSheet()` now sets `id: 'lay-on-hands'` on Lay on hands. Running `npx jest src/screens/character-sheet/play/index.test.tsx` passes all 9 tests with zero `console.error` or duplicate-key warnings. [sparseSheet](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L36)
5. **Regression checks and scope.**
   - `npm run check` passed: Prettier, ESLint, TypeScript, 75 Jest suites (876 tests), `cspell` (217 files, 0 issues) and `check:routes`. Finish checks reported scope, frontend and accessibility passed (273 lines added, no backend changes).
   - Brief changes (`b7d20d5`) accurately reflect the plan owner's decisions and add the four new tab folders to `Allowed paths`; all 18 changed files on the branch stay within the allowlist.
   - `docs/sheet-build/comparison/F5/commit` (`dfff6d9e65c8bcd21a491b687afecea24bc1f954`) matches `HEAD`.

## Differences from the frames

Measured on the retaken comparison captures at `dfff6d9e65c8bcd21a491b687afecea24bc1f954` (pixel-identical to rounds 1 and 2):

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
