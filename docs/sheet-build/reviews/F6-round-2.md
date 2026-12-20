## Questions for you

None.

## Review summary

Round 1 found two gaps in the Stats tests. Round 2 confirmed the new assertions catch all three original regressions, but replacing the four-shape count lost coverage for the empty square beside None. No production code changed.

- **must-fix — Round 1, finding 2 (still open in round 2).** The legend test passes if None loses its square. In `frontend/src/screens/character-sheet/stats/index.test.tsx`, assert that None contains a rank shape as well as checking that it has no fill.

## Fix verification

- **Round 1, finding 1 — closed.** Removing the override from the saving throw rows while keeping the legend intact now fails the Strength +5 accessible-name lookup. The test also checks the badge inside that button.
- **Round 1, finding 2 — must-fix.** Giving Half the Proficient fill or disabling wrapping now fails the Alarra test. However, at `frontend/src/screens/character-sheet/stats/index.test.tsx:102`, checking for no fill succeeds even when the entire shape is missing. I rendered the shape only for non-null ranks in memory. Alarra then had a bare None label alongside three squares. The original test failed with three shapes instead of four, while all six updated Stats tests passed. Keep the new checks and require the hidden `rank-shape` inside `noneItem` or restore the four-shape count.

I ran the four regressions separately in Jest without changing source files. On the unchanged branch, `npm run check` passed, including all 901 tests. Only the Stats test and handoff changed. No test cases were removed.

## Differences from the frames

The comparison commit matched the reviewed head `542604f46c9371a10a867f9cc676a1e1affb29a2`. Only frame 10 has a paired app image.

- 10 — The header's armor ring and rail labels sit slightly higher, the Condition and Rest controls are taller, and the tabs and bottom edge sit about a point lower. The background grid and dots have a different alignment.
- 10 — Abilities and Skills omit Edit. Proficiency moves to the right edge. The ability tiles and Saving throws block start about 8 points higher. The Skills legend starts about 16 points higher, exposing the second line with “Set by you” at the bottom of the viewport.
- 10 — Below the captured viewport, Armor reads “Light armor, medium armor, heavy armor, shields” instead of “Light, medium and heavy armor, shields”. Proficiencies and languages omits Edit and both Add rows.

Open must-fix findings: 1
