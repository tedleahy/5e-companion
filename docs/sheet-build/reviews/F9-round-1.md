## Questions for you

None.

## Review summary

Checked the plan, brief, tests, diff, frame 15, five sheets in Chromium and Android screenshots at both text sizes. Five must-fix findings, no should-fix findings.

- Expanding Brenna's note with the keyboard moves the focused Show less button completely below the viewport.
- Empty strings for age, ideals and notes leave blank labels and blocks on an otherwise sparse sheet.
- The level-up tests would accept a primary button with a handler and no keyboard focus outline.
- The note tests would accept a box without its wash or rule ring.
- The tests miss Alarra's template content and Thorn's feature text. A lost background group or a missing feature summary can pass.

## Brief against the plan

Reviewed `0ff2b69cc4f4ba8db2c8c865ae34747ac4845bce` against `origin/feature/sheet-m1`. The unchanged brief covers milestone 1's Character content, the sheet plan's draft substitution, the design system's profile and fold, and the fixture templates. Show all is explicitly in scope. Hiding an impossible next level at 20 is a reasonable exception to the standing offer. No missing plan decisions.

## Tests against the brief

The tests cover heading order, draft substitution, level arithmetic, grouped options, rules, null fields and the fold threshold, sizing, toggle state and hit slop. The following gaps are from inspection, without changing the implementation.

1. **must-fix — Level-up button, criterion 3.** `frontend/src/screens/character-sheet/character/index.test.tsx` checks the text and button name in "offers the next level". Swapping the secondary button in `level-up-card.tsx` for a primary action with the same label would pass. The shared press tests exercise the shadow but don't check this button's outlined face, absent action or visible keyboard focus. Assert the secondary styling and lack of an action, then exercise press and web focus on the rendered button.
2. **must-fix — Note surface, criterion 11.** `frontend/src/screens/character-sheet/character/notes.test.tsx` checks height and overflow only on the box. Removing either the wash or the inset rule in `notes.tsx:68-72` leaves those checks green. Include both theme styles in the existing box assertion.
3. **must-fix — Fixture content, criterion 13.** `frontend/src/screens/character-sheet/character/index.test.tsx` never renders Alarra and checks Thorn's feature count and rules without checking their text. The accessibility pages wait for About Alarra and About Thorn. Dropping Alarra's Acolyte group or omitting Thorn's Dueling summary would satisfy those checks. Assert the ordered template content, including Alarra's short note, using the existing block helper.

## Code and real-app findings

4. **must-fix — Focus moves off screen on expansion.** Reproduced in Chromium at 390 × 900 on Brenna. Focus Magic initiate, Tab to Show all, then press Space or Enter. The button's bottom goes from y=871 to y=995. Show less still owns focus but its entire ring is below the viewport. `frontend/src/screens/character-sheet/character/notes.tsx:33-61` grows the box above the button without keeping keyboard focus visible. After keyboard expansion, scroll the focused control into view with minimal movement and test its bounds in a phone-height viewport.
5. **must-fix — Empty fields still draw, criteria 2 and 10.** Reproduced in Chromium with the sparse Kethra response, changing only `profile.age`, `profile.ideals` and `notes` from null to empty strings. About Kethra, Age, Ideals, Notes and Saves as you type all appeared without values. The model accepts empty strings and the sheet types permit them. `frontend/src/screens/character-sheet/character/about.tsx:52` and `index.tsx:44` exclude only null. Omit empty values before deciding whether to show each block and cover this variant alongside the null case. Preserve line breaks in populated notes.

## Differences from the frames

The comparison commit matches the reviewed head. Only frame 15 has an app image.

- **15** — The app starts with the tall plate. The mockup has the compact back arrow, first name, Hex, abbreviated HP and AC. The app shows the token, level, full name, ancestry and class, menu, full HP strip, four stats and condition and rest controls. Tabs and content start about 192 points lower, with a different grid background offset. The level-up card aligns after accounting for the plate.
- **15** — Features and traits has no Edit button, so its header is shorter. Rows are slightly shorter, chevrons heavier, and the app uses straight apostrophes in Devil's sight and Dark One's names. The image ends at Half-elf where the mockup shows its three rows and the start of the next group.
- **15** — Below the paired crop, the app also omits Add a feature, About's Edit button and the reserved save-status space. The profile uses a straight apostrophe in didn't.

## Scope, handoff and checks

All changes are within the allowed paths. The handoff describes the diff accurately. Its focus observation holds on arrival at the control, but expansion moves it out of view. I compared the four fixture tabs and sparse draft response in Chromium, including the text of the three drawn templates. I inspected Brenna's scrolled features, profile and six complete folded lines and Vesper's multiclass card on Android at 1× and 2×. No split words or escaped numbers in those shots. I did not test a native draft or screen reader.

`bin/check-step F9` passed scope, formatting, lint, typechecking, all 909 tests in 77 suites, spelling, routes and accessibility (zero violations on 27 pages at four widths). Backend skipped. The 379 added production lines exceed the estimate of about 300.

Open must-fix findings: 5
