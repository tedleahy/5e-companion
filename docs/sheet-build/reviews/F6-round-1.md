## Questions for you

None.

## Review summary

Checked the brief against milestone 1 and the frames, reviewed the tests and diff, and exercised Stats in Chromium and Android. Two must-fix test gaps, no should-fix findings. The current UI displayed the expected ranks and badges.

- **must-fix** — The saving throw override test checks the Skills legend alone. It still passes if the overridden Strength row loses its badge and accessible “set by you” announcement.
- **must-fix** — The legend test counts four shapes without checking their meanings or wrapping. It still passes if Half uses the Proficient square and the legend cannot wrap at large text sizes.

## Findings

I reproduced both gaps by changing the Stats module in memory for an uncached Jest run. All 109 tests in the Stats tab, SkillRows and character display suites passed with all three changes applied together. No source file changed.

1. **must-fix** — Brief 7, `frontend/src/screens/character-sheet/stats/index.test.tsx:150-165`. The test gives Brenna a +5 Strength save override. Clearing only the override passed to the save rows leaves “Set by you” in the legend and removes the pencil and announcement from Strength. Assert the +5 button's complete accessible name and its own hidden override badge in the existing test. The shared row test covers Medicine, and the save conversion test uses a save without an override.
2. **must-fix** — Brief 8, `frontend/src/screens/character-sheet/stats/index.test.tsx:93-99`. Changing Half's rank to proficient makes the legend explain two different ranks with identical full squares. Changing the container to nowrap also eliminates the second line needed for Alarra's badge at 390. Assert the rank paired with each label and wrapping on the legend. The shared RankShape tests can continue to cover the drawing itself.

## Plan, scope and handoff

The brief covers the read-only blocks, data order and F3 reuse. Its formatting and enlarged-text choices fit the plan. The only brief amendment allows the two spelling entries needed by the fixture expectations. No files outside the amended paths changed. A local `git merge-tree` against F7 showed overlapping additions to `frontend/cspell-words.txt` and `docs/sheet-build/frames.json`. Keep both steps' entries when merging. The shared accessibility page changes merged cleanly in that check.

The handoff matches the diff and explains the formatting decisions. Its frame comparison understates small positioning differences listed below. The endpoint waits for integration, so I used the golden sheets and the sparse response.

## Differences from the frames

The comparison commit matched the reviewed head `61c6ae622c44a2f5514dcb01c661d0b0927d0014`. Only frame 10 has a paired app image.

- 10 — The header's armor ring and rail labels sit slightly higher, the Condition and Rest controls are taller, and the tabs and bottom edge sit about a point lower. The background grid and dots have a different alignment.
- 10 — Abilities and Skills omit Edit. Proficiency moves to the right edge. The ability tiles and Saving throws block start about 8 points higher. The Skills legend starts about 16 points higher, exposing the second line with “Set by you” at the bottom of the viewport.
- 10 — Below the captured viewport, Armor reads “Light armor, medium armor, heavy armor, shields” instead of “Light, medium and heavy armor, shields”. Proficiencies and languages omits Edit and both Add rows.

## Verification

- `bin/check-step F6` passed scope and frontend (901 tests), skipped backend and stopped in accessibility when Chromium reported “Inspected target navigated or closed” on the component library at 820. Rerunning the unchanged `npm run check:a11y` passed with zero violations on 26 pages at four widths.
- In Chromium at 360 and 390, all four golden sheets and sparse Kethra showed the five headings, equal ability tiles, accessible scores or unset text and the compact header on scroll, returning to tall at the top. Alarra's Medicine announced the override.
- Reviewed Android captures of Thorn and Alarra at 1× and 2×. The long ability names, rank legend, skill bonuses, note, passives and proficiency lists fit without mid-word splits or text escaping its shape.

Open must-fix findings: 2
