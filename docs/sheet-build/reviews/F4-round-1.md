# F4 review, round 1

Reviewed `8e215934247c8ffad19df4472cef8a9477770b09` against `feature/sheet-m1`.

## Brief against the plan

The brief covers the plate, tabs, pinned scrolling, compact snap, sparse warnings and centered column called for by the plan. Git history confirms that the brief stayed as first committed. The 390-point width and the scroll thresholds are reasonable choices within milestone 1. I found no choice requiring the plan owner's decision. [Plan](../../character-sheet-build-plan.html#m1-steps), [milestone scope](../../character-sheet-build-plan.html#m1), [brief](../briefs/F4.md)

1. **must-fix. Register the frames changed by the shell.** The brief cites the tall and compact headers, four-tab bar and sparse warning, but omits the visual comparison required by the chain. For example, Brenna's loaded header and the sparse sheet now render a tab bar, but neither frame 1 nor frame 62 has an F4 entry. The comparison step has no inputs for F4, so the owner receives no app and mockup pairs when the step goes to review. Confirmed against the manifest and worktree. Register the affected frames and use the manifest's mockup-only form where the corresponding app state cannot be captured in F4. [Building](../chain.md#building), [frame manifest](../frames.json)

2. **must-fix. Exercise the new shell states in the accessibility sweep.** The checklist calls for a page for every new tab and state. All three loaded sheet entries stop on the initial Play tab with the tall plate. For example, the sweep can pass if the compact Back link is unnamed or the Gear panel is mislabeled, because it never opens either state. Confirmed by tracing the entries and runner. This concerns the shell's selected-tab and compact states. [Review checklist](../review-checklist.md#L3), [sheet accessibility entries](../../../frontend/scripts/a11y/pages.js#L129)

## Tests against the brief

The suites exercise list navigation, the tall plate and tabs, the first character ID change, normal snap and expansion, tab reset with keyboard focus, breakpoint changes, and the F1 retry and refresh behavior. All 25 screen tests passed together with the three temporary regressions described in findings 3–5 applied through an isolated Jest transform.

3. **must-fix. Cover a casting card with an empty spell list (criterion 2).** With a casting card and `spells: []`, the character should keep five tabs. A regression that uses only `sheet.spells.length` hides Spells in that case and passes the suite. Brenna has both forms of spell access, Thorn has neither, and the one-spell variant checks the other branch. Reproduced with the isolated transform. [Spell tab test](../../../frontend/src/screens/character-sheet/index.test.tsx#L395)

4. **must-fix. Cover a short body with some post-snap scroll remaining (criterion 6).** With a viewport of 812 points and 1,014 points of content before a 192-point shrink, the maximum compact offset would be 10. The plate must stay tall. A guard that only skips the snap when there is zero overflow passes the current 950-point test, but it would snap and then expand as the offset clamps to 10. Reproduced the passing tests with that guard in the isolated transform. [Short-body test](../../../frontend/src/screens/character-sheet/index.test.tsx#L539)

5. **must-fix. Assert the warning detail from the API (criterion 8).** A sparse sheet sends a lead and a detail explaining the dashes. Passing the lead twice renders a repeated heading and drops the explanation, yet all screen tests pass. Reproduced with the isolated transform. The tests cover the action labels and API order. [Warning assertions](../../../frontend/src/screens/character-sheet/index.test.tsx#L617)

6. **must-fix. Cover the missing-settings shell (criterion 11).** Opening the sheet without `EXPO_PUBLIC_API_URL` should show the Character heading and Back link and no tabs. The test only checks the development notice and variable name, so it would still pass if that branch replaced the entire shell with the notice and left no way to return to the list. Confirmed by inspecting the assertions. [Missing-settings test](../../../frontend/src/screens/character-sheet/index.test.tsx#L279)

## Code and real-app findings

7. **must-fix. Keep keyboard focus in the sheet when the plate snaps.** In Chromium at 390 × 812, I opened Brenna, added a 1,400-point spacer to the tab panel as in the handoff, focused Back and pressed Page Down. The compact Back link appeared, but focus went to the document body. A keyboard user loses their place during an ordinary scroll even though the same Back action is still visible. Reproduced in the fixture web export. [Plate swap](../../../frontend/src/screens/character-sheet/index.tsx#L187)

8. **must-fix. Preserve focus and commit the Play fallback when Spells disappears (criterion 3).** With Spells selected and focused on Brenna, I simulated a refreshed sheet with empty spellcasting and spells in the browser's query cache. Play became selected, but focus went to the document body. Restoring the original data then switched back to Spells without a selection by the user. The fallback changes the rendered tab while keeping the previous selection in state. Reproduced in Chromium with the fixture web export. [Tab fallback](../../../frontend/src/screens/character-sheet/index.tsx#L99)

9. **must-fix. Reset selection on each character ID change (criterion 3).** With one mounted screen, select Gear on Brenna, change the ID to Thorn, then change it back without selecting a tab on Thorn. Thorn starts on Play, but Brenna returns on Gear. The old selection stays in state and takes effect again when its ID matches. Reproduced with the real screen and seeded fixture responses in an isolated Jest test. The browser trial used ordinary routes, which mounted distinct screens. [State and ID effect](../../../frontend/src/screens/character-sheet/index.tsx#L84), [existing one-way test](../../../frontend/src/screens/character-sheet/index.test.tsx#L479)

## Checks, scope and handoff

- `bin/check-step F4` passed scope, frontend and accessibility. All 842 Jest tests passed, spelling reported zero issues, and the accessibility sweep reported zero violations on 15 pages at 390, 820, 1180 and 1440 points. The backend check was skipped because the diff has no backend changes.
- Every changed path is inside the brief's allowlist. The diff adds 305 lines excluding tests, docs and lockfiles, against the brief's estimate of about 200.
- The handoff matches the diff's implementation and accessibility page additions. The size estimate in its breakdown is off. The shell file has 269 additions and 11 deletions, for 258 net additions. The handoff's overall count of 305 added lines is correct.
- I ran the golden-fixture web export in local headless Chromium after T3 preview reported that AppArmor blocked its browser sandbox. At 390 × 812, opening Brenna from the list showed five tabs and a 304.2-point tall header. A 580-point spacer stayed tall at scrollTop 80. A 1,400-point spacer gave a 112.2-point compact header at scrollTop 120, switched back at 10, and reset to 0 with focus on Gear after ArrowRight from Spells. Resizing across the breakpoint preserved the selected and focused tab. At 1440 × 900 the scrolled header and body aligned in a 390-point column with the scrollbar at the window edge. Thorn showed four tabs and +3 Proficiency. The missing sheet showed a centered Character plate, Back and no tabs.
- I took and inspected [Brenna at 1×](../../../frontend/shots/android/characters-brenna-1x.png), [Brenna at 2×](../../../frontend/shots/android/characters-brenna-2x.png), [Thorn at 1×](../../../frontend/shots/android/characters-thorn-1x.png) and [Thorn at 2×](../../../frontend/shots/android/characters-thorn-2x.png) with `bin/android-shot` in Expo Go on the 411-point Android emulator. Labels and numbers stayed inside their shapes and there were no mid-word line breaks. Brenna's 2× name uses the intended ellipsis. Both tab bars keep the accent shadow, and Thorn shows Proficiency. The fixture tab panels are empty, so the Android captures show the tall plate. Native scrolling and screen-reader behavior remain unverified.

## Differences from the frames

There is no `docs/sheet-build/comparison/F4/` directory, comparison commit or paired capture at the reviewed head.

Open must-fix findings: 9
