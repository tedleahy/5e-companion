# B6a review, round 3

Checked `47fc396` against round 2 at `965c013`. The plan owner asked for this extra round to settle should-fix finding 8 from round 1. I checked only that fix and whether it broke anything.

## Questions for you

None.

## Review summary

Finding 8 is fixed and the fix broke nothing. Limited spell rows now say `60 ft`, and False life gives temporary hit points without the Disciple of life bonus. All 8 must-fix findings from round 1 stay fixed. You have since decided the three should-fix findings that were open:

- **Fixed after this review (finding 13):** with Disciple of life, a limited Heal now reads "heals 78" instead of "heals 70+8". You asked me, the reviewer, to make this change, so **no other model has reviewed it**. It's in `SheetSpellRoll#expression`.
- **Moved to a new step, B5d (finding 9):** a finesse weapon shows a bonus from Strength alone when Dexterity is missing. Every character will have all six scores.
- **Moved to B5d (finding 10):** manual range text such as "5 ft, thrown 20/60 ft" gives the wrong distances, and manual actions other than attacks lose their saved to-hit, damage and range. Distances will be stored as numbers.

## Finding 8

**Fixed.** I gave Brenna's limited Cure wounds grant every SRD spell in turn, at its own level and two levels higher, with and without Disciple of life. I compared each row with the code from round 2, in a transaction that was rolled back.

- No row says "feet" any more. Touch, Self and ranges in miles are unchanged.
- The only rows that changed by more than the unit are False life's. It now reads "Self, gives 1d4+4 temporary hit points", and the same with Disciple of life. Two levels higher it gives 1d4+14.
- Every spell that restores hit points has the same dice and bonus as before.
- `SheetSpellRoll#hit_point_summary` returns the whole phrase and replaces `healing`, which had no other caller. A later step that uses it gets the right wording and bonus.

## Did the fix break anything?

- Attacks and actions are identical before and after on all seven seeded characters. The four fixtures match without edits.
- I made seven deliberate changes to the fixed code, one at a time, in a scratch copy with its own test database. Each one failed a test. The copy and its database are removed.
- No existing test changed. The commit adds three.

## New finding

13. **should-fix. Flat healing and its bonus aren't added together.** With Disciple of life, Heal reads "heals 70+8", Mass heal "heals 700+11" and Regenerate "heals 4d8+15+9". The amounts are right, but the sum is left to the player. This was there before the fix, and I missed it in the earlier rounds. It needs a cleric of the Life domain with one of these spells as a limited grant. The Spells tab would show the same text if it uses `hit_point_summary`. `backend/app/services/sheet_spell_roll.rb:82`

**Fixed after this review**, at the plan owner's request. I ran every SRD spell again as for finding 8. Five of the 1,206 rows changed, all Heal, Mass heal or Regenerate with Disciple of life. No damage dice changed, and neither did any seeded character. A new test covers Heal and Regenerate with and without the feature.

## Checks

The results below are from before the fix for finding 13.

`bin/check-step B6a` passed scope, frontend and backend (222 Rails tests, 1,403 assertions). Accessibility was skipped because the diff has no frontend changes. The step adds 535 lines against about 520 expected.

## Differences from the frames

`docs/sheet-build/comparison/B6a/` doesn't exist, and B6a has no entry in `frames.json`.

Open must-fix findings: 0
