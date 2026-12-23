# F1 review, round 2

Reviewed the fixes from `4cb5bbffa7103ef2c2a5c6efd8c0dc8d3e10cbcc` through `590377d9e401d12d929043682a9edfbe3ae1d68c`.

## Round 1 findings

1. **must-fix, closed — Four fixture lookups.** The passing fixture test fetches each ID and checks the matching ID, character name and presence of sheet data. Fixture requests are still checked against the network mock.
2. **must-fix, closed — Back from a direct entry replaces the sheet.** The passing router test now checks that the stack has no route to go back to. In Chromium, I visited Kethra after Mudge, followed Kethra's plate Back to the list, then used browser Back. It returned to Mudge's sheet URL.
3. **must-fix, closed — State controls and alert semantics.** The passing tests require both error titles to be inside alerts and exercise Back and the absence of tabs on the loading, generic failure, not-found and signed-out screens.
4. **must-fix, closed — Missing settings in the accessibility run.** The standard run now opens the sheet with the API token omitted and waits for “API settings missing” before measuring the page. I reran the standard check, which passed for all 13 pages at all four widths.
5. **must-fix, closed — Malformed IDs stay out of other API endpoints.** Against seeded Rails in Chromium, both `/characters/%252e%252e` and `/characters/%252e` displayed “Character not found” and sent zero API requests. A valid Kethra link still requested `/api/v1/characters/6` and displayed the expected pre-B7 404. The new API tests cover both dot IDs.
6. **must-fix, closed — Release fixture data stays out when the flag is unset.** I exported web releases with the fixture flag on, unset, then on again, using one Metro cache throughout and no `--clear`. Both enabled bundles contained distinctive item IDs from all four fixtures. The disabled bundle contained none of the four markers. The Metro cache regression test passed.
7. **must-fix, closed — Back preserves list scroll.** I repeated the original 390 × 560 Chromium trial against the six Rails seeds. I scrolled to the bottom, opened Kethra with a pointer and used the plate Back. The scroll offset remained at 617 CSS pixels and the scrollable height remained 1177 pixels. In a separate trial, opening Thorn and returning also preserved the search text. The new test exercises the zero-height footer notification that caused the scroll shift.
8. **must-fix, closed as outside F1 — Focus across a list breakpoint.** The current build still drops focus to the body when Thorn's desktop Open sheet link is focused at 1440 and the window resizes to 1180. I agree with the builder's dispute. The builder reproduced this on the pre-F1 branch, which already rebuilds the list rows or cards at the breakpoint. The broader focus restoration work is deferred in the [character list plan](../../character-list-ui-plan.html). F1 closes with that behavior still present.

## Checks

`bin/check-step F1` passed scope, frontend and accessibility. All 629 Jest tests passed, with zero accessibility violations on 13 pages at four widths. The backend check was skipped because the diff has no backend changes. The scope check counted 434 added lines against about 420 in the brief. The round's allowlist edits cover the accessibility harness and the Metro test and leave the acceptance criteria intact. I found no regressions in the changes under review.

The browser retests used local headless Chromium and a disposable seeded Rails database. AppArmor blocked the T3 browser preview. Native device behavior was outside this retest.

## Differences from the frames

The comparison `commit` matches the reviewed branch head. I compared frames 59–61 at 390 × 812 using the original 2× captures.

- **59** — The app's plate chevron is a link and the mockup's is a button. The blue spinner arc sits farther clockwise in the mockup capture. The ring edges and loading label rasterize slightly differently, and the paper grid has small color differences along its lines and dots.
- **60** — The app's plate chevron is a link and the mockup's is a button. The app uses straight apostrophes in the notice title and body, where the mockup uses curly ones. The plate title, notice title and body, and Try again label have slightly different glyph antialiasing. The paper grid has small color differences along its lines and dots.
- **61** — The app's plate chevron is a link and the mockup's is a button. The plate title, notice title and body, and Back to characters label have slightly different glyph antialiasing. The paper grid has small color differences along its lines and dots.

Open must-fix findings: 0
