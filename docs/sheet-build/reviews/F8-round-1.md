## Questions for you

None.

## Review summary

Checked the plan and brief revision, tests, implementation, fixture rows, frame 14 and Android at both text sizes. Three must-fix test gaps, no should-fix findings and no questions. The current implementation handles all three cases correctly.

- **must-fix** The tests allow the find field to disappear for characters with six or fewer items, including Thorn. Check that a character with just one item can search.
- **must-fix** The tests accept matches in descriptions. Searching for “torch” should give no results even though Brenna's Tinderbox mentions a torch.
- **must-fix** Alarra's and Thorn's tests check row counts only. Losing the ×2 on Thorn's Handaxe or showing Alarra's backpack contents as loose items would pass. Check the ordered rows and nesting against frames d16 and d41.

## Brief against the plan

The read-only groups, container nesting, money and shared F3 rows follow the milestone and the Gear section of the sheet plan. The brief revision records the owner's decision on moving Find from Spells, now explicitly allowed by the build plan. No acceptance criterion changed. The always-visible field for nonempty inventories and the quantity after Handaxe are consistent with the sheet plan.

## Tests against the brief

I ran the Gear suite without the Jest cache with three substitutions in memory. All 16 tests passed together with the following regressions. Paths below refer to `frontend/src/screens/character-sheet/gear/index.test.tsx`.

1. **must-fix — Criterion 7, lines 191–206 and 344–353.** Changing the positive item threshold from zero to six hid search on Thorn. The accessibility page checks for Smith's tools, so it would still load. Render one loose item, find the field by name, and search for it.
2. **must-fix — Criterion 8, lines 208–226.** Matching against the concatenated name and summary passed. “torch” occurs only in the Tinderbox summary. Assert the no-match message for that query to protect name-only filtering.
3. **must-fix — Criterion 13, lines 143–156.** Forcing Handaxe quantity to one passed. Compare the existing `rows()` output to the two frames, including the quantity after Handaxe and Alarra's four indented rows. I checked both fixture inventories against the mockup source. The current data agrees with the agreed quantity placement.

## Scope and handoff

All nine changed paths are allowed. No extra edits or active sibling conflicts. The 276 added lines include the relocated field, whose only changes are imports and documentation. The handoff matches the diff. One detail about the comparison needs correcting. The generated phone frame already reads “Tap to change”, as does the app. The desktop frames use “Click to change”.

## Differences from the frames

The comparison commit matches the reviewed head `1eaaccddcb8b8f17f82522098e397ab0704de354`. d16 and d41 have only mockup images.

- **14** The app opens with the tall plate. The mockup has the compact plate with Brenna's first name, Hex, inline HP and AC. The app shows her portrait initial, level, full name, class, menu, HP bar and instructions, full stat rail, condition controls and Rest. The tabs and Money start about 192 points lower, leaving the bottom edge of Attuned and the start of Carried outside the capture.
- **14** Equipped and Attuned omit Edit, shortening both headers and moving “1 of 3” to the right edge. Carried also omits Edit in the scrolled app. The visible coins, find field, item text, marks and rules otherwise agree.

## Verification

`bin/check-step F8` passed scope and frontend checks including 959 tests (the handoff says 958). Accessibility found zero violations on 39 pages at four widths. Backend skipped because there were no backend changes.

I used the four fixtures through the Chromium checks and Brenna in Expo Go. I inspected Android screenshots at 1× and 2× from Money through Prayer book. Coin tiles reflowed, text stayed inside the Gear controls and the backpack indentation held. At both sizes I typed “zzz”, verified the no-match card with the keyboard up, tapped Clear search once and saw an empty field and Equipped again with the keyboard still up. I did not listen to TalkBack or VoiceOver.

Open must-fix findings: 3
