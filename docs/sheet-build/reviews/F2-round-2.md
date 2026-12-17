# F2 review, round 2

Reviewed `b949762d2b4d986feb58b1f76fc3c25330855edf` against round one's review commit, `c9ade51b0dcfa0be28af9ac106c6ba5b246809b2`. The two brief edits restore the frame 62 example and specify visible keyboard focus as requested.

## Round-one must-fix findings

1. **must-fix, closed. Frame 62 saved-data sparse plate.** The brief and library include Kethra alongside level-0 Nyra. In the seeded 390 px library, Kethra showed `28/28` HP, the overridden `18 AC`, unset Initiative and Speed, and `+2` Proficiency. The compact story preserves Kethra's saved HP and override. Finding 7 tracks the remaining library test gap.
2. **must-fix, closed. Visible keyboard focus.** The brief now requires focus outlines on handlerless controls. The new tests cover them for the plate controls and tabs, including both surface inks where supported. In Chromium, the handlerless Condition, vitals and tabs showed solid 2 px outlines on keyboard focus.
3. **must-fix, closed. Badge placement and artwork coverage.** The tests assert the level badge's lower-right position, the override pencil path and accent-text ring, and badge absence on a normal armor ring.
4. **must-fix, closed. Vitals and rail coverage.** The tests assert the vitals card fill and temporary block gap and check for visible rail value and caption text.
5. **must-fix, closed. Interactive marks and Condition artwork coverage.** The tests exercise each tone's pressed ring and assert the visible Condition text and plus path.
6. **must-fix, open. Tab icon coverage.** The tests now check four-tab fill and identify the correct focus destination. I also repeated the ArrowRight, ArrowLeft, Home and End trial in Chromium. The icon assertions only inspect SVG container props. Both relevant test suites still passed when I removed every path and circle from those containers in a disposable Jest transform. All five visible icons could disappear while the tests report success. [Tab icon assertions](../../../frontend/src/components/sheet-tabs.test.tsx#L29)
7. **must-fix, open. Coverage of the required library states.** Both Back hrefs, tall status inks, interactive Condition and the two tab stories have coverage. Back also returned to the seeded list in Chromium. The new library test checks Kethra's name, HP and override, but still passed when a disposable Jest transform gave Kethra set Initiative and Speed and `+3` Proficiency. This loses the saved-data sparse rail specified in criterion 14. Assert those three tiles within Kethra's story. [Library state assertions](../../../frontend/src/screens/component-library.test.tsx#L58)
8. **must-fix, closed. Release fixture payloads.** I cleared Metro, exported a production web bundle with `EXPO_PUBLIC_FIXTURES` unset, and scanned every JavaScript file. None of the four fixture IDs from round one were present. Both the development export and the production export with the flag enabled still contained all four IDs, and the development library rendered the stories.
9. **must-fix, closed. Midtone token contrast.** I rerendered the original `#777777` token in Chromium. Its initial now uses `#000000` at 4.69:1, up from 4.32:1. The test covers that input and the adjacent midtones.
10. **must-fix, closed. List token scaling.** The cap was removed from the initial, restoring the list and draft behavior. The list regression test passed. Verified through rendered native props in Jest. Device verification remains pending.
11. **must-fix, closed. Android tab activation.** The Android and iOS tests verify that unselected tabs receive no `tabIndex`. This removes the path that cleared the Android click listener. Chromium still used the expected roving tab stop. TalkBack verification remains pending.
12. **must-fix, closed. Short mark hit area.** I reran the original one-character `X` case in the standalone button and both plates. At 390 px each web hit area measured 45 × 44 px, and the left and right edges both hit the control. The tests guard the minimum width and hit slop.
13. **must-fix, open. Compact HP and AC at narrow widths.** At 390 px, the original long concentration name leaves Brenna's heading, HP and AC inside the row. At 320 px, the library's compact plate is 277 px wide. In that same width the original long name still pushes the ring to x=286.5–322.5, past the plate and partly off-screen. The fixes also introduced this overflow for the seeded `Hex` story. Round one's ring ended at x=279 at the same viewport width. The fixed seeded ring answers across only about 22 px before the scroll gutter. Reproduced in Chromium by comparing the two seeded builds and mounting the original long-name input at the library's width. [Compact sizing](../../../frontend/src/components/sheet-plate.tsx#L548)
14. **must-fix, closed. Zero maximum treated as unset.** With the original `{ current: 0, maximum: 0, temporary: 0 }` input, the compact control now shows an en dash and announces “Hit points not set.” The tall cutout still shows the unset state. Reproduced in Chromium and covered by the new test.
15. **must-fix, closed. Character label at 320 px.** The visible label now fits both selected and unselected in Chromium. It measures 55 px wide with no horizontal clipping. The new target-size regression is recorded below.

## Regression from the fixes

**must-fix. Keep all five tab targets at least 44 px wide at 320 px.** In the seeded component library, the change that gives Character more space narrows Play, Stats, Spells and Gear from about 46.6 px to about 43.5 px. I confirmed that a point 21.95 px to the right of each tab's center misses that tab, including after selecting Character. The four-tab story still meets the threshold. This finding is separate from the count of open round-one findings. [Tab sizing](../../../frontend/src/components/sheet-tabs.tsx#L181)

## Checks

- `bin/check-step F2` passed scope, frontend and accessibility. All 700 Jest tests passed, with zero accessibility violations on 13 pages at 390, 820, 1180 and 1440 px. The 320 px cases above were separate browser trials. The backend check was skipped because the diff has no backend changes. The script counted 2,148 added lines against about 950 in the brief.
- I used local headless Chromium because AppArmor blocked T3 preview. The seeded keyboard and Back trials produced no browser console errors. The isolated test probes changed no worktree files.
- The fix diff stays within the allowed paths.

## Differences from the frames

No `docs/sheet-build/comparison/F2/` directory or F2 entries in `frames.json` exist at the reviewed head, so there are no paired captures or comparison commit to verify.

## Plan owner's decisions, 17 December 2026

These settle everything left open above.

- **Finding 6, waived.** The tests check that every tab has its icon. Someone deleting only the drawing inside one isn't a plausible regression.
- **Finding 7, fixed.** `sheet-plate.test.tsx` now checks that the tall plate shows dashes for unset Initiative and Speed beside `+2` Proficiency. The library test doesn't repeat it.
- **Finding 13, waived.** Layouts are fully supported from 360 points wide, and 320 only has to stay usable. With the plate at a full 320, the seeded `Hex` story and the long spell name both keep the armor ring on screen. It runs 5 points past the edge with `131/144 +12 temp` and a status mark. Everything tried from 344 up fits.
- **Tab target regression, waived.** The 43.5 px tabs come from the library's margins and a desktop scrollbar, which leave the bar 277 px wide. In a full 320 px bar every tab is at least 54 px wide.

Open must-fix findings: 0
