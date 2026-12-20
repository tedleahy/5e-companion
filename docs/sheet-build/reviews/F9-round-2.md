## Questions for you

None.

## Review summary

Round 1 raised five must-fix findings. Round 2 confirmed both behavior fixes and closed two test gaps. One test gap remains. No new findings or open should-fix items.

- **Round 1, must-fix 1** — The level-up button is inert as required, but the new test in `frontend/src/screens/character-sheet/character/index.test.tsx` only compares card text after a press. I added an alert handler in memory and confirmed it fired while all 17 tab tests passed.

## Fix verification

Checked only the changes from `8694aeb` to `ec0ba74`. Formatting, lint, typechecking and all 915 tests passed. The previous null case and its assertions remain intact alongside the new empty-string case.

1. **must-fix, partly resolved.** The new test covers the outlined face, shadow, pressed movement and keyboard outline. At `index.test.tsx:210-213`, an action that leaves the text unchanged still passes. I intercepted the source read in Jest and added an `onPress` calling `Alert.alert("Level up")` to the secondary button. A trace after the call confirmed the action ran. Assert that the rendered `SecondaryButton` receives no `onPress` in this state. The checked-in implementation already satisfies that requirement.
2. **Closed.** The six-line case now checks the wash and inset rule alongside height and button absence.
3. **Closed.** The ordered comparisons include Alarra's background group, profile and multiline note, and Thorn's Dueling summary and remaining feature rows.
4. **Closed.** In Chromium at 390 × 900, I tabbed from Magic initiate to Show all. Both Space and Enter expanded the note with focus retained and the button bottom at y=894.6, leaving room for the five-point outline. Both folded it back to y=870.6. Before the fix the expanded button ended at y=994.6.
5. **Closed.** With empty strings for age, ideals and notes in the sparse Kethra response, Chromium showed only the draft card and Resume. No empty headings or Notes hint remained.

I also checked the new wrapper around Show all on Android. At 1× and 2×, six whole lines fit and tapping about 21 points above the button center expanded the note.

## Differences from the frames

The comparison commit matches the reviewed head. Only frame 15 has an app image.

- **15** — The app starts with the tall plate. The mockup has the compact back arrow, first name, Hex, abbreviated HP and AC. The app shows the token, level, full name, ancestry and class, menu, full HP strip, four stats and condition and rest controls. Tabs and content start about 192 points lower, with a different grid background offset. The level-up card aligns after accounting for the plate.
- **15** — Features and traits has no Edit button, so its header is shorter. Rows are slightly shorter, chevrons heavier, and the app uses straight apostrophes in Devil's sight and Dark One's names. The image ends at Half-elf where the mockup shows its three rows and the start of the next group.
- **15** — Below the paired crop, the app also omits Add a feature, About's Edit button and the reserved save-status space. The profile uses a straight apostrophe in didn't.

Open must-fix findings: 1
