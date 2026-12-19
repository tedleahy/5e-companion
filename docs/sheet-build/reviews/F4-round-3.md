# F4 review, round 3

Reviewed `7c2b8d84421b5e1c3fab35adf784eae808af5953` against the round-two review commit, `e34229a8a970bf2a8464110505114a4511ef08b6`. The plan owner authorized this extra round for the two findings still open.

## Findings from round 2

7. **must-fix, closed. Keep keyboard focus through the snap.** I repeated both hit-point transitions in local Chromium with Brenna at 390 × 812 and a 1,400-point spacer. Scrolling down to offset 120 kept focus on compact hit points and kept the offset at 120. Pressing Home from compact hit points restored the tall plate and its hit-point button at offset 0. On the round-two build, both transitions lost hit-point focus and Home left the plate compact after jumping down the page. The new Jest assertions exercise the two button names and verify that focus restoration prevents scrolling. Back still kept focus across Page Down and Page Up. [Focus restoration](../../../frontend/src/screens/character-sheet/index.tsx#L162), [regression test](../../../frontend/src/screens/character-sheet/index.test.tsx#L811)
8. **must-fix, closed. Focus when Spells disappears.** I selected and focused Spells with ArrowRight from Stats, then simulated a sheet refresh with no spells or spellcasting in Chromium. Play became selected and received keyboard focus. Restoring spells kept Play selected and focused. A refresh with Back focused left focus there, and an intentional blur before refresh did not move focus back into the tabs. The round-two build dropped focus to the document body on removal. The updated Jest test models Chromium's focusout event while the removed tab is still connected and its related target is null. [Focus tracking](../../../frontend/src/screens/character-sheet/index.tsx#L133), [regression test](../../../frontend/src/screens/character-sheet/index.test.tsx#L854)

## Checks and scope

- ArrowRight from the compact tab bar still selected and focused Stats and restored the tall plate at offset 0. The independent Chromium probes ran against the round-two export and the fixed export. The fixed screen and test files match the committed versions.
- The targeted sheet and plate suites passed all 41 tests. `bin/check-step F4` passed scope, frontend and accessibility. All 845 Jest tests passed and the accessibility sweep found zero violations across 20 pages at four widths. The backend check was skipped because the diff has no backend changes.
- The changes are within the brief's allowed paths and the handoff matches the fixes. The extra round changed web focus handling and its tests.

## Differences from the frames

I regenerated the comparison from the reviewed commit. Every PNG has the same SHA-256 hash as in round two. Frames 2, 6 and 62 have only mockups. [Comparison](../comparison/F4/index.html)

- **Frame 1.** The app's Play panel ends in blank paper. The mockup shows Resources for Pact magic, Dark One’s own luck, Hit dice, Magic initiate and Ring of spell storing, followed by Pact blade and Dagger under Attacks. In the app, the HP line and rail captions show slight glyph-rendering differences. The AC number is about 2.5 points higher. Its caption is about 4 points farther right and 1.5 points lower. Concentrating, Inspired and Condition are about 2 points higher. Rest is about half a point taller, and the tabs and shadow sit about half a point lower.
- **Frame 7.** The mockup fills the app's blank Play area with the spell-slot grid, Channel divinity and Hit dice under Resources, followed by Mace and Sacred flame under Attacks. The app has minor glyph-rendering differences at the end of the HP line and in the rail captions. The AC number and caption, Condition, Rest, tabs and shadow have the same offsets as in frame 1.
- **Frame 44.** The app shows Thorn's undimmed plate and four tabs above blank paper. The mockup shows a scrim, an outline on the active menu button and a Resources block with Second wind, Action surge and Hit dice. Its bottom sheet has a rose top shadow, Thorn's name, Add a spell with the explanation about Spells, Edit basic details with its subtitle, a divider, Delete character and Close. The AC number and caption, rail captions, Condition, Rest, tabs and shadow have the same small differences as in frame 7.

Open must-fix findings: 0
