# B6a review, round 2

Checked `526651d` against the round 1 review at `2927f2e`.

## Questions for you

None.

## Review summary

Round 1 found 8 must-fix and 4 should-fix problems. All 8 must-fix findings are fixed, and the repeated SRD check is gone. The fixes broke nothing: the four fixtures still match, and no test was dropped or weakened. Three should-fix findings from round 1 are still open for you to decide on, and round 2 added none.

- **should-fix, round 1 (finding 8):** limited spell rows say `60 feet` where the rest of the sheet says `60 ft`. They also say False life heals, when it gives temporary hit points.
- **should-fix, round 1 (finding 9):** a finesse weapon still shows a bonus from Strength alone when Dexterity is missing.
- **should-fix, round 1 (finding 10):** manual range text such as "5 ft, thrown 20/60 ft" gives the wrong distances, and manual actions other than attacks lose their saved to-hit, damage and range.

## Must-fix findings from round 1

I repeated each reproduction on the seeded development characters, in transactions that were rolled back.

1. **Fixed. Dueling and belt weapons.** With a Dagger on Thorn's belt, Warhammer stays at 1d8+6. With Warhammer on the belt, it drops to 1d8+4. Two weapons in hand still cancel the bonus.
2. **Fixed. Thirsting blade.** Brenna gets an Attack row reading "Two attacks with the pact weapon". With Extra attack as well, the row uses the Extra attack wording and the two don't stack.
3. **Fixed. Recurring actions.** 29 more SRD concentration spells have a repeat cost and a summary. Vesper's Detect thoughts and Clairvoyance now show as Active actions. Hunter's mark, Gust of wind and Arcane hand show as bonus actions, and Call lightning, Vampiric touch and Levitate as actions.
4. **Fixed. Opportunity attack.** With Shocking grasp and no Dagger, Vesper has no Opportunity attack row. A manual melee attack is still offered.
5. **Fixed. Manual save DC.** Thorn's Breath weapon now has the summary "DC 14", placed before any text the player wrote.
6. **Fixed. Long casting times.** Find familiar reads "1 hour, 10 feet", Identify "1 minute, Touch", and Prayer of healing starts with "10 minutes". They stay under Action because the contract has no group for longer casts, which is reasonable.
7. **Fixed. Produce flame.** Its row has a range of 30 ft.
12. **Fixed. Missing tests.** I repeated the changes that round 1 listed as going unnoticed, and added one that drops saved feature position and four that undo parts of the fixes or the class order. All 17 changes now fail a test.

## Did the fixes break anything?

- All four fixtures still match both services in order and content. Kethra, Mudge and Orik still have no attacks and only Common actions.
- The only existing test that changed gained a 7th-level spell, and its assertions still check the same upcast notes and dice. The other changes add tests.
- Finding 11 was also fixed. `SheetActions::Srd` holds the shared check, and all three services use it.
- The new manifest entries don't repeat any existing key.

## Checks

- `bin/check-step B6a` passed scope, frontend (862 Jest tests) and backend (219 Rails tests, 1,397 assertions). Accessibility was skipped because the diff has no frontend changes.
- An earlier run reported the frontend check as failed while my test changes and another step's check were using the same machine. I didn't keep that run's output, so the cause isn't confirmed. This step changes no frontend files, and the same commit passed once the machine was free.
- The new file, `backend/app/services/sheet_actions/srd.rb`, is inside the allowed paths. The handoff's account of each fix matches the diff.

## Differences from the frames

`docs/sheet-build/comparison/B6a/` doesn't exist, and B6a has no entry in `frames.json`.

Open must-fix findings: 0
