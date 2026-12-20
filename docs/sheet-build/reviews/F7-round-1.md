## Questions for you

### Should Spells and Gear share the Find field?

**Why it comes up.** Brenna searches for spells and items in the same paper field in both mockups. The build plan asks tab builders to stop and ask before adding a new reusable control. F7 made the entire control local to Spells, including its clear button and keyboard focus behavior.

**What happens if nothing changes.** Players can search spells. Gear's builder will need to copy the field or import it from Spells, which makes it easy for keyboard and accessibility fixes to reach only one tab.

**Options.** A. I recommend moving the field and its tests to the shared sheet components in F7 and allowing F8 to reuse it. Players get consistent controls and the change needs a small expansion of F7's allowed paths. B. Leave the field here and move it when Gear starts. Players see the same field, but F8 needs permission to move F7's files and update its imports.

**What waits on it.** F7 can merge first under B. Decide before F8 builds item search.

## Review summary

Checked the plan, brief changes, tests, implementation, frames 3 and 8, and Android fixtures. Five must-fix findings, two should-fix findings and one question.

- **must-fix** On Android the first tap on Clear search dismisses the keyboard and leaves Brenna's filter active.
- **must-fix** Search tests accept prefix-only matching, uppercase query failures and checking only the first casting source for preparation.
- **must-fix** A search for Cure wounds can incorrectly retain “Cast at 3rd” without failing a test.
- **must-fix** The tests pass with Vesper's four cantrips missing, higher levels dropped and level blocks sorted locally.
- **must-fix** The resource tests accept “Two casting” and a hardcoded “Long rest” for short-rest slots.
- **should-fix** Reuse the existing recovery labels so later copy changes reach both tabs.
- **should-fix** Reuse the resource row layout for spell slots while keeping the slot-specific control name.

## Brief against the plan

The casting cards, prepared paths, slot placement, API order and fixture scope agree with the milestone, the sheet plan's cleric and wizard decisions, and the design system. The two brief revisions correct real issues. The dictionary additions cover three words in the tests. The mockups leave the first row's top border transparent, and the code and assertions changed to follow that evidence.

**Question — Find field ownership.** The brief's choices call the field Spells-only. See the question above, `docs/character-sheet-build-plan.html:1346–1350`, `docs/character-sheet-plan.md:463` and the same field in `mockups/character-sheet.html:1304,1825`. The control at `spells/find-field.tsx:16–136` already accepts a generic placeholder, value and callbacks. Record the owner's choice in the brief before treating this as a settled exception.

## Tests against the brief

Paths below start in `frontend/src/screens/character-sheet/` unless stated otherwise. I ran both Spells suites with temporary in-memory substitutions in two runs. All 14 tests passed in each run. These are gaps in the tests, not failures of the current formatting or filtering code.

**2. must-fix — Search (7–8).** At `spells/index.test.tsx:503–536`, “fire” is a lowercase prefix of Fireball. Replacing the substring check with `name.toLowerCase().startsWith(trimmed)` passed. Try “BALL” and expect Fireball. Checking only the first source for preparation also passed. Put a preparing source second and assert the prepared label and empty message.

**3. must-fix — Filtered Pact note (11).** At `spells/index.test.tsx:87–110,437–471`, ignoring the visible paths in the Pact condition still passed. Search Brenna for “Cure wounds”. Its feat and ring cast at 1st and 2nd, so assert that the 1st-level block loses “Cast at 3rd”. Clear the query and check that the note returns.

**4. must-fix — Spell list completeness and order (9–10, 13).** At `spells/index.test.tsx:213–260`, dropping cantrips for multiclass characters passed. Assert Fire bolt, Mage hand, Message and Minor illusion alongside Vesper's eight leveled spells. Sorting groups by level and dropping levels above 4 for preparing casters also passed. Supply a 9th-level spell before a lower level and assert both headings in the supplied order.

**5. must-fix — Resource copy (3, 5).** At `spells/index.test.tsx:333–435`, making the plural noun singular and hardcoding the slot block's recovery both passed. Give Magic initiate a maximum of two and expect “Two castings” with its ordinary resource summary. Give the first slot a short rest and leave the second on a long rest. Expect “Short rest” in the heading.

## Implementation and real use

**1. must-fix — Clear takes two taps (8).** Reproduced in Expo Go on Android. On Brenna's Spells tab I entered “zzz” and tapped the center of Clear search with the soft keyboard open. Android reported the keyboard hidden and the input unfocused, still containing “zzz”, with the no-match message still present. The sheet's `index.tsx:307–317` leaves the scroll view on its default first-tap dismissal behavior. The test at `spells/find-field.test.tsx:7–41` fires the press directly, bypassing that parent. Extend scope to the sheet shell and its test, use `keyboardShouldPersistTaps="handled"` as the character list does, and verify one tap restores the list and keeps input focus.

**6. should-fix — Recovery labels.** `spells/copy.ts:1–13` duplicates all four entries from `frontend/src/characters/display.ts:151–160`. Export one rest-label helper there and call it from both the resource summary fallback and the Spells callers. Coordinate the shared file with F6.

**7. should-fix — Slot layout.** `spells/spell-slots-block.tsx:25–78` repeats the stacking hook, label, uses, divider and spacing from `frontend/src/components/sheet-blocks/resource-row.tsx:28–75`. When shared component edits are allowed, add an optional control label defaulting to the visible name. Pass the slot's API name there, keep the visible ordinal and slot summary in F7, and delete the duplicate view and styles.

## Differences from the frames

The comparison commit matches the reviewed head `201912cc27e4bda81f5d3ca1234f9959c8e4ae13`. Both pairs are 390 × 812 at double pixel density.

- Frame 3. The app opens with Brenna's tall plate, full name, portrait, class line, menu, hit points bar, stat rail, conditions and Rest. The mockup has the compact name, Hex, hit points and armor class. The first card starts about 192 points lower. The two cards together are about a point shorter, with slightly higher uses rows. The first cantrip's text sits about a point higher relative to its block and its chevron is heavier. Only Chill touch fits where the mockup reaches Sacred flame.
- Frame 8. Alarra's expanded plate replaces the compact name, hit points and armor class. The Cleric card starts about 192 points lower and is about half a point shorter, with the preparation row slightly higher. The slot block and field move down about 191 points. The screenshot ends partway through Find instead of showing the cantrips through part of Spare the dying.

## Checks, scope and handoff

The first check stopped during accessibility testing. The full rerun of `bin/check-step F7` passed scope, formatting, lint, type checking, 903 tests in 77 suites, spelling, routes and Chromium accessibility (zero violations on 25 pages at four widths). Backend checks were skipped because no backend files changed.

I inspected 22 Expo Go captures at 411 points across Brenna, Alarra and Vesper at 1× and 2×, including the opening plates, casting cards, slot rows, Find and scrolled spells. The new tab content showed no split words, clipped numbers or overflowing labels in those views. The existing tall plate ellipsizes Brenna's name at 2×. Vesper's four cantrips and eight leveled spells appeared in the 1× captures. I used the golden fixtures, as the endpoint comes later.

All 12 changed files are allowed. The dictionary was outside the original list but explicitly added before its edit. A three-way comparison with the active F6 branch shows conflicts at the ends of `frontend/cspell-words.txt` and `docs/sheet-build/frames.json`. Keep both additions when merging. The accessibility page additions merge cleanly.

The handoff describes the diff accurately apart from calling the comparison exact and describing preparation and resources as alternatives. The card can show both. The 618 added lines exceed the estimate of 350. The repeated row layout and recovery labels account for some of the excess.

Open must-fix findings: 5
