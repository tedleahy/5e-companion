## Questions for you

### Should Spells and Gear share the Find field?

**Why it comes up.** Brenna searches for spells and items in the same paper field in both mockups. The build plan asks tab builders to stop and ask before adding a new reusable control. F7 made the entire control local to Spells, including its clear button and keyboard focus behavior.

**What happens if nothing changes.** Players can search spells. Gear's builder will need to copy the field or import it from Spells, which makes it easy for keyboard and accessibility fixes to reach only one tab.

**Options.** A. I recommend moving the field and its tests to the shared sheet components in F7 and allowing F8 to reuse it. Players get consistent controls and the change needs a small expansion of F7's allowed paths. B. Leave the field here and move it when Gear starts. Players see the same field, but F8 needs permission to move F7's files and update its imports.

**What waits on it.** F7 can merge first under B. Decide before F8 builds item search.

## Review summary

Round 1 found five must-fix issues and two should-fix issues. Round 2 confirmed all five fixes and the shared recovery labels, with no new regressions.

- **Round 1 should-fix #7** — `frontend/src/screens/character-sheet/spells/spell-slots-block.tsx` still duplicates the resource row layout. When shared component changes are allowed, let `ResourceRow` accept a separate control label so the visible “1st level” can keep the accessible name “1st-level slots”.

## Fix verification

I checked the changes from `99e1869` to `73ae9bc`. I repeated the regression checks against both versions of the tests, applying the changes in memory to both text and buffer reads. The earlier text-only method could miss Jest's buffer reads. The old Spells tests passed with the regressions below, while the revised tests failed on the corresponding assertions.

1. **must-fix closed.** In Expo Go on Android, I typed “zzz” on Brenna's Spells tab. With the keyboard open, one tap on Clear search removed the no-match message, restored Cantrips and left the empty input focused with the keyboard still visible. Removing `keyboardShouldPersistTaps="handled"` made the new shell test fail.
2. **must-fix closed.** Prefix-only matching and case-sensitive query handling each failed the padded “BALL” search. Looking only at the first source failed the prepared-search test with Cleric second.
3. **must-fix closed.** Ignoring visible spell paths added “Cast at 3rd” to the Cure wounds result and failed the test. The test also checks the note returns after clearing.
4. **must-fix closed.** Hiding multiclass cantrips, dropping high levels for preparing casters and sorting level blocks each failed the revised assertions. The mixed prepared paths and null-level spell remain covered.
5. **must-fix closed.** Using “Two casting” and forcing “Long rest” each failed the resource tests. The standard fixture still covers long-rest recovery.
6. **should-fix closed.** Both tabs now use the same recovery labels in `frontend/src/characters/display.ts`. Explicit resource summaries still take precedence.

Formatting, lint and type checking passed. After the first test process stopped, the serial rerun passed all 904 tests in 77 suites. No existing behavior assertion was lost or weakened. The changed inputs exercise the same cases with stricter expectations.

## Differences from the frames

The comparison commit matches the reviewed head `73ae9bc85d947682e4aa238ac168c676fd561759`. Both pairs are 390 × 812 at double pixel density.

- Frame 3. The app opens with Brenna's tall plate, full name, portrait, class line, menu, hit points bar, stat rail, conditions and Rest. The mockup has the compact name, Hex, hit points and armor class. The first card starts about 192 points lower. The two cards together are about a point shorter, with slightly higher uses rows. The first cantrip's text sits about a point higher relative to its block and its chevron is heavier. Only Chill touch fits where the mockup reaches Sacred flame.
- Frame 8. Alarra's expanded plate replaces the compact name, hit points and armor class. The Cleric card starts about 192 points lower and is about half a point shorter, with the preparation row slightly higher. The slot block and field move down about 191 points. The screenshot ends partway through Find instead of showing the cantrips through part of Spare the dying.

Open must-fix findings: 0
