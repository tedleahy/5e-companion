# F3 review, round 2

Checked the fixes at `e5f89b8887dc12c9c915a7cf177b46e350443238` against the [round-one review](F3-round-1.md) and the [builder's handoff](../handoffs/F3.md). Finding numbers below match round one.

## Findings from round one

1. **must-fix.** Closed. The block test checks the horizontal heading row, the note after the title with an automatic left margin, and the heading alone when the note is omitted. At 360 px in Chromium, Attuned had its note against the right edge and A heading alone had one heading child. [Block test](../../../frontend/src/components/block.test.tsx#L33)
2. **must-fix.** Closed. The pool test now checks each sign inside its named button and the count between the buttons. The rendered Lay on hands row had Spend, `15/15`, and Restore in that order. [Pool test](../../../frontend/src/components/resource-row.test.tsx#L148)
3. **must-fix.** Closed. The tests now check the contents, order, and roles of the attack, hit, and damage cells for an attack bonus and a save. They check the order of both damage rolls and their types and the grouping of the stacked native row. In Chromium, the library's Warhammer showed both rolls in its Damage cell and its unknown bonus under Hit. [Attack table test](../../../frontend/src/components/attack-table.test.tsx#L56)
4. **must-fix.** Closed. The tests assert all 18 skills in order, six real fixture saving throws, the normal two-column layout, and the badge after the bonus. I measured equal columns in both the skills and saves stories at 360 px. [Skill row test](../../../frontend/src/components/skill-rows.test.tsx#L19)
5. **must-fix.** Closed. The coin test checks each tile's name, height, and equal flex sizing. In Chromium at 360 px all five widths matched within subpixel rounding, and the accessible name was “112 Gold”. [Coin test](../../../frontend/src/components/coin-tiles.test.tsx#L12)
6. **must-fix.** Closed. The nested-container test requires the inner list to be a descendant of the outer one and checks both levels for indentation and a left rule. In Chromium, Pouch's Tinderbox sat one level farther in than Backpack's contents. [Item row test](../../../frontend/src/components/item-row.test.tsx#L62)
7. **must-fix.** Closed. The library test checks each warning's own button and identifies the strip by its text. I verified Fix with spent slots, Open with Hunger of Hadar, and zero buttons on the sparse warning in Chromium. [Library test](../../../frontend/src/screens/component-library.test.tsx#L185)
8. **must-fix.** Open for the library's two-roll regression test. The requested stories now render, including the two rolls on Warhammer, the unknown bonus and DC, Alarra's bonus-action attack, all four rest fallbacks, fixture saves, two levels of nesting, the custom equipment location, and the fixture profile values. The library test checks for “cold” anywhere. In a scratch copy I replaced the Warhammer story's damage array with just its `1d6 cold` entry. All four library tests still passed, even though the library then had no attack with two damage rolls. Assert both rolls inside the same Warhammer damage cell in the library story. The component-level test already covers rendering both rolls when they are supplied. [Library test](../../../frontend/src/screens/component-library.test.tsx#L159) · [Warhammer story](../../../frontend/src/screens/component-library.tsx#L774)
9. **must-fix.** Closed. At 360 px, holding the same filled Pact magic pip now produced a visible light inset line. The empty pip retained its blue ring. I also measured all 54 individual targets at 360 and 390 px and hit-tested their centers and near their corners. Seven were 44 × 44, eight were 26 × 44, and 39 were 24 × 44, with no misses or overlapping neighbors. The regression tests cover the filled ring and per-pip hit areas. [Pip tests](../../../frontend/src/components/resource-row.test.tsx#L88)
10. **must-fix.** Closed. Chromium's accessibility tree names the previously affected buttons “Acrobatics +0, not proficient” and “Strength not set, not proficient”. The test now asserts the first name and the library test checks the second. [Skill test](../../../frontend/src/components/skill-rows.test.tsx#L27) · [Library test](../../../frontend/src/screens/component-library.test.tsx#L151)
11. **must-fix.** Closed. I repeated the 360 px Chromium reproduction with the same 308 px row and the full custom location ending in “under the weatherproof buckle”. The mark fit in 154 px, and the name and summary stayed to its left. The Mark test covers the width constraint and removal of the single-line limit. [Mark test](../../../frontend/src/components/marks.test.tsx#L31)
12. **must-fix.** Closed. I repeated the Expo Go check on the 411-point Android emulator. All five tiles were equal at 1×. At 2×, three tiles wrapped above two, with the same widths and heights and all denominations and counts readable. The enlarged-text test checks the shared sizing and the spacer that preserves the last row's widths. [Coin layout test](../../../frontend/src/components/coin-tiles.test.tsx#L57)

## Regression checks

- `env mise exec -- bin/check-step F3` passed scope, frontend, and accessibility. 69 Jest suites and 802 tests passed, with zero web accessibility violations on 13 pages at four widths. The backend check was skipped because the diff has no backend changes. The step adds 1,626 lines excluding tests, docs, and lockfiles.
- I ran the golden-fixture library in local Chromium after T3 preview was blocked by AppArmor. I captured the coin grid and the custom location and nesting story in Expo Go at 1× and 2×. The marks, numbers, and visible text fit in those captures. Screenshots are in `/tmp/f3-round2.3LweiC/`. I found no app regression in the changed behavior. TalkBack and VoiceOver were untested.

## Differences from the frames

There is no `docs/sheet-build/comparison/F3/` directory and F3 has no entries in `frames.json`. There are no paired captures or comparison commit to verify.

## After the plan owner's answers

8. Closed by the builder in `aa9449b`. The library test now finds the one row with a cold roll, checks it is the Warhammer, and checks its damage cell reads `1d8+6bludgeoning1d6cold`. Replacing the story's damage with only the cold roll fails it.

Open must-fix findings: 0
