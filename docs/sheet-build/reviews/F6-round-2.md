## Questions for you

None.

## Review summary

Round 1 found gaps in the saving throw and rank legend tests. Round 2 confirmed the original fixes and caught lost coverage for the empty square beside None. The follow-up assertion restores that coverage. Both findings are closed.

None.

## Fix verification

- **Round 1, finding 1 — closed.** Removing the override from the saving throw rows while keeping the legend intact now fails the Strength +5 accessible-name lookup. The test also checks the badge inside that button.
- **Round 1, finding 2 — closed after follow-up.** Giving Half the Proficient fill or disabling wrapping fails the Alarra test. Round 2 found that the test still passed when None lost its square. The test now requires a `rank-shape` inside `noneItem` and checks that it has no fill. Removing the square in memory caused the new assertion to fail.

I ran the four regressions separately in Jest without changing source files. On the unchanged branch, `npm run check` passed, including all 901 tests. Only the Stats test and handoff changed. No test cases were removed.

## Differences from the frames

The comparison commit matched the reviewed head `542604f46c9371a10a867f9cc676a1e1affb29a2`. Only frame 10 has a paired app image.

- 10 — The header's armor ring and rail labels sit slightly higher, the Condition and Rest controls are taller, and the tabs and bottom edge sit about a point lower. The background grid and dots have a different alignment.
- 10 — Abilities and Skills omit Edit. Proficiency moves to the right edge. The ability tiles and Saving throws block start about 8 points higher. The Skills legend starts about 16 points higher, exposing the second line with “Set by you” at the bottom of the viewport.
- 10 — Below the captured viewport, Armor reads “Light armor, medium armor, heavy armor, shields” instead of “Light, medium and heavy armor, shields”. Proficiencies and languages omits Edit and both Add rows.

Open must-fix findings: 0
