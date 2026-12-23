# F5 review, round 1

Reviewed `04fe4cdbc3160f76be31ff5191601aeb29adf7c5` against `origin/feature/sheet-m1`.

## Brief against the plan

The brief covers Play's Resources, Attacks and Actions blocks, the spell-slot grid, `TAB_CONTENT` in the sheet shell, and omitting empty blocks, using F3's components without modifying `src/components/`. Both post-commit edits to the brief are legitimate: `c7b58af` adds criterion 13 for real shell faults found while trying the filled tab, and `6f33159` corrects criterion 11 after `check:a11y`'s hit-area sweep failed controls scrolled behind the sticky header. (One minor note in prose: both the brief and handoff say the plan gives no rule for "Tap a box to spend", whereas `docs/character-sheet-plan.md` already states it shows only when the block has pips; the implemented behavior matches.) [Plan](../../character-sheet-build-plan.html#m1-steps), [sheet plan](../../character-sheet-plan.md), [brief](../briefs/F5.md)

1. **question. Confirm whether a single spell-slot level should use `SlotGrid` or an ordinary row.** The brief places a single `spell_slots` resource in `SlotGrid` ("Spell slots" over "Long rest", then a "1st" grid cell), while the sheet plan describes the grid for "slots across several levels" and `mockups/character-sheet.html` draws Mudge's single 1st-level slot resource as an ordinary `.res` row ("Spell slots" / "1st level, long rest" beside the pips). None of the four milestone 1 fixtures has only one `spell_slots` level, and the API contract sends `name: "1st-level slots"` with `summary: null`. Confirm whether keeping `SlotGrid` for one level is intended. [Brief choice](../briefs/F5.md#L44), [sheet plan](../../character-sheet-plan.md#L714), [Mudge Play mockup](../../../mockups/character-sheet.html#L8171)

## Tests against the brief

The suites cover Brenna's and Alarra's Play text and order, Thorn's omitted action-type label and row rules, `SlotGrid`'s levels, adjustable control names/values, 1.3× stacking threshold and scaled label widths, `ordinal(1..9)`, and the shell's `scrollPaddingTop` and bottom safe-area inset. All 35 tests in `play/index.test.tsx` and `character-sheet/index.test.tsx` still passed with each of the four regressions below applied via an isolated Jest transform.

2. **must-fix. Assert resource pip and pool counts in `PlayTab` (criterion 3).** Each resource row must show its pips or count from the API. In `play/index.test.tsx`, `blocks().Resources` only collects `<Text>` nodes (ignoring `PipRow`'s `aria-label` and `aria-valuetext`), and the sparse-sheet test slices `.slice(0, 2)` and skips Lay on hands's `15/15` count and stepper controls. Replacing `current={resource.current}` with `current={0}` on `<ResourceRow>` in `play/index.tsx` renders zero remaining uses for every non-slot resource (Brenna's Pact magic `0 of 2 left`, Hit dice `0 of 6 left`, Kethra's `0/15`), yet all 35 tests pass. Reproduced with an isolated Jest transform. [PlayTab resources](../../../frontend/src/screens/character-sheet/play/index.tsx#L43-L50), [PlayTab tests](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L61-L69), [sparse test](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L152-L160)

3. **must-fix. Cover an empty Actions block (criterion 2).** A block with nothing in it must not be drawn. `play/index.test.tsx` tests `attacks: []` and `resources: []`, but never `actions: []`. Removing the `actions.length > 0 &&` guard in `play/index.tsx` renders an empty `Actions` block for a character with no actions, yet all 35 tests pass. Reproduced with an isolated Jest transform. [Actions guard](../../../frontend/src/screens/character-sheet/play/index.tsx#L23), [empty-block tests](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L152-L166)

4. **must-fix. Cover "Tap a box to spend" when a sheet mixes a large pool and pip resources (criterion 4).** The hint must appear whenever at least one resource shows boxes, such as a paladin with Lay on hands (`15/15`) alongside spell slots or hit dice. The tests only cover all-pip sheets and an all-pool sheet. Changing `resources.some(...)` to `resources.every(...)` in `play/index.tsx` hides the hint on any mixed sheet, yet all 35 tests pass. Reproduced with an isolated Jest transform. [Hint check](../../../frontend/src/screens/character-sheet/play/index.tsx#L31), [PlayTab tests](../../../frontend/src/screens/character-sheet/play/index.test.tsx#L152-L160)

5. **should-fix. Check every remaining unimplemented tab stays empty in `TAB_CONTENT` (criterion 1).** `character-sheet/index.test.tsx` only switches to `Stats` to check that Play's blocks disappear, leaving `Spells`, `Gear` and `Character` unchecked. Mapping `spells: PlayTab` in `TAB_CONTENT` renders Play's blocks on Spells while all 35 tests pass. Reproduced with an isolated Jest transform. [TAB_CONTENT](../../../frontend/src/screens/character-sheet/index.tsx#L69-L75), [default-tab test](../../../frontend/src/screens/character-sheet/index.test.tsx#L540-L555)

## Code and real-app findings

No defects found in the implementation or real-app trials.

- **Chromium web export (mock API serving all four fixtures and Frame 62's sparse sheet):**
  - Full-height captures at 390 wide for Brenna, Alarra, Thorn, Vesper and Kethra show every expected block, level 2 heading, row, line, mark, rule, attack, action and warning strip in API order with zero horizontal overflow.
  - `SlotGrid` columns align identically (`1st`/`3rd` at `x = 0`, `2nd`/`4th` at `x = 168.5` at 390 wide and `x = 153.5` at 360 wide, 44 points tall) with no clipping at 390 or 360 wide. At 320 wide (with desktop scrollbar), `1st`'s four pips extend 7.6 points into the 14-point column gap, leaving 6.4 points clear before `2nd`.
  - Scrolling Brenna, Alarra and Thorn snaps from tall (304 pt, `scrollPaddingTop: 316px`) to compact (112 pt, `scrollPaddingTop: 124px`) past 56 and back at or below 16 without bouncing; Kethra fits without scrolling and stays tall.
  - Tabbing forward and Shift+Tabbing backward through every focusable control on Brenna and Alarra at 390 × 812 kept every focused control clear below `sheet-header` (`obscuredTop: false`, `obscuredBottom: false`), including across the compact-to-tall transition.
- **Android emulator (411 wide, Expo Go, `bin/android-shot` at 1× and 2× text size):**
  - Inspected [Alarra top 1×](../../../frontend/shots/android/characters-alarra-alarra-vane-1x.png), [Alarra bottom 1×](../../../frontend/shots/android/characters-alarra-disciple-of-life-1x.png), [Alarra top 2×](../../../frontend/shots/android/characters-alarra-alarra-vane-2x.png), [Alarra bottom 2×](../../../frontend/shots/android/characters-alarra-disciple-of-life-2x.png), [Brenna top 1×](../../../frontend/shots/android/characters-brenna-brenna-duskhollow-1x.png), [Brenna bottom 1×](../../../frontend/shots/android/characters-brenna-dark-one-s-blessing-1x.png), [Brenna top 2×](../../../frontend/shots/android/characters-brenna-brenna-duskhollow-2x.png) and [Brenna bottom 2×](../../../frontend/shots/android/characters-brenna-dark-one-s-blessing-2x.png).
  - At 1×, `SlotGrid` sits cleanly in two aligned columns; at 2×, it stacks to one column with aligned pips and no text splitting or leaving its shape. Scrolling snaps to the compact header cleanly, and the bottom of the Actions card clears the Android system navigation bar at both 1× and 2×.

## Checks, scope and handoff

- `bin/check-step F5` passed: scope passed, frontend passed (75 Jest suites, 863 tests, 0 spelling issues), accessibility passed (0 violations on 22 pages at 4 widths), backend skipped (no backend changes), size 243 lines added excluding tests, docs and lockfiles against the brief's estimate of about 200.
- All 12 changed files stay within the brief's allowed paths.
- The handoff accurately reflects the diff, checks, brief edits and real-app trials.
- `docs/sheet-build/comparison/F5/commit` (`04fe4cdbc3160f76be31ff5191601aeb29adf7c5`) matches the branch head.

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

Open must-fix findings: 3
