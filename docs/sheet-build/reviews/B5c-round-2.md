# B5c review, round 2

Checked `66aaccfe67684a749f6d5de0e407fa77fe4b8d10` against the round 1 review at `a7dcd6b813296587d7df6e336d1ee5790dc54eb2`.

## Review summary

Round 1 found eight must-fix findings, one should-fix and one question. Round 2 confirmed all eight
fixes and found one regression. After round 2, the builder thread fixed that regression and should-fix
10 at the plan owner's request, and simplified both services. No reviewer has checked those later
changes. One question is still open.

### Question for you: what should the sheet show when a resource has no known maximum?

**Why it comes up.** Each resource row shows the uses left out of a maximum. The agreed contract says the
maximum is always a number (`Resource.maximum` in `frontend/src/api/character-sheet.ts`). `SheetResources`
can't always give one, and returns null in two different situations:

- **Unknown:** the class isn't linked to the SRD catalog, or a manual resource was saved without a
  maximum. Unlinking Vesper's Wizard class gives 1st-level slots with 2 left and no maximum.
- **Unlimited:** a level 20 Barbarian's Rage has no limit. This is the only unlimited SRD resource the
  service derives.

No seeded character hits either one.

**What happens if nothing changes.** The app draws no boxes for a null maximum, and a screen reader says
"2 of null left". Unknown and unlimited look the same.

**Options**

- **A. Allow null for unknown, and add an `unlimited` flag (recommended).** Unknown shows the uses left
  with no maximum, and unlimited shows "Unlimited" with nothing to spend. The sheet is right in both
  cases. It costs one new contract field and two small display cases.
- **B. Allow null for both.** Both show the uses left with no maximum. It's one display case, but a level
  20 Barbarian sees "6" where the rule says unlimited.
- **C. Keep the number, and use the uses left as the maximum when it's unknown.** The app doesn't change,
  but the sheet shows a maximum nobody entered, and it shrinks as uses are spent. Rage still needs an
  answer.

**What waits on it.** Merging this step doesn't. B7 sends this field to the app, so it needs the answer
before it starts. A and B also change the contract type and the resource rows that F5 uses.

**To answer:** reply with A, B or C.

## Round 1 findings

1. **must-fix, closed.** I set seeded Mudge's saved hit-die reset to `short_rest` again. The service returned `long_rest` and the half-recovery summary. The brief and test now cover legacy rows.
2. **must-fix, closed.** Brenna's official ring still gets its summary from the manifest. The same external key on a homebrew item's charges now gives a null summary. The brief lists the manifest in its allowed paths. The fix introduced a separate reset-phrase regression below.
4. **must-fix, closed.** The added tests failed when I made class cards follow load order and when I removed a linked spell as grounds for showing a class card. I applied each change in memory and restored the original service between runs.
5. **must-fix, closed.** The expanded tests failed when I removed slot tiers 6–9, separately for single-class and multiclass characters, when I lowered the multiclass cap to 19, and when I dropped Mystic Arcanum tiers 7–9.
6. **must-fix, closed.** Giving all three of seeded Brenna's Magic initiate paths a Charisma override changed the card and every path to Charisma, DC 15 and attack +7. The test now checks the card.
7. **must-fix, closed.** At Warlock 11, Mass suggestion with the `mystic_arcanum` role has no Pact Magic `cast_at_level`, so it keeps its base sixth level. Hex still gets 5th level and the Arcanum pool still has one use. The test checks both cast-level results.
8. **must-fix, closed.** A seeded character with Barbarian 19 got six Rage uses. At Barbarian 20 the service no longer leaked `9999` and returned null. A boundary test covers both levels. The contract decision in question 3 remains open.
9. **must-fix, closed.** Separate feat and item grants with the same homebrew source and external key each linked to their own pool in both the cast card and the spell path. The test asserts both links.

## Regression from the fixes

- **must-fix. The ring's summary can contradict its saved recovery timing.** I set the official ring on seeded Brenna to the supported `reset_on: "dawn"` in a rolled-back transaction. Before the fix that row produced `Stored levels, at dawn`. The new code produces `Stored levels, refilled by hand` while still sending `reset_on: "dawn"`. The manifest now includes the manual-refill phrase in the static text. The ring's identity can supply the static part and the actual reset timing can supply the rest. The normal seeded ring still matches its fixture. This is new in round 2 and is outside the count of open round 1 findings. [Manifest entry](../../../backend/config/srd/summaries.yml#L82), [resource summary lookup](../../../backend/app/services/sheet_resources.rb#L257)

  **Closed after round 2.** The manifest line is now `Stored levels` and the service adds the row's own
  reset timing. A test covers `manual` and `dawn`.

## Plan-owner decisions from round 1

- **question 3.** Decide how the sheet contract should distinguish an unknown maximum from unlimited uses. Both currently return null, and the approved frontend contract expects a number.
- **should-fix 10, closed after round 2.** The plan owner asked for the fix. Class and subclass features
  now win over manual ones with the same name, and a test covers it.

## Verification

`BUNDLE_FROZEN=true env mise exec -- bin/check-step B5c` passed scope, frontend (849 tests) and backend (186 tests, 1,143 assertions). Accessibility was skipped because no frontend files changed.

I repeated the normalized service comparisons with seeded Brenna, Alarra, Thorn and Vesper. The resources, casting cards and all spell-path links and cast levels still match. Kethra and Mudge still give the expected sparse results. I rolled back each targeted change to seed data.

## Differences from the frames

There is no `docs/sheet-build/comparison/B5c/` directory.

Open must-fix findings: 0
