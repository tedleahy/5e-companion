## Questions for you

None.

## Review summary

Round 1's eight must-fix findings and the same-name Portent should-fix are closed. The owner answered the maximum question, and the round 2 ring regression is fixed. Round 3 found two must-fix issues and no open should-fix issues. All four seeded sheets matched their fixtures.

- **Round 3, must-fix.** In `backend/app/services/sheet_resources.rb`, matching every feature key by prefix lets Ki empowered strikes set Ki's position even when the actual Ki feature comes later. This can reverse Ki and Second wind on Play.
- **Round 3, must-fix.** The same service treats every derived maximum of 9,999 as unlimited. The brief reserves this flag for SRD Barbarian Rage at the level-20 progression entry. A saved class level of 9,999 made its hit dice unlimited.

## Reproductions

1. **must-fix. Feature order can follow an unrelated feature.** I added Monk 6 and Fighter 2 to seeded Kethra and saved the SRD features in this order — Ki empowered strikes, Second wind, Ki. The service returned Ki before Second wind. The earlier `ki-empowered-strikes` wins the prefix search over the exact `ki` feature. I also reproduced Fighter Indomitable taking the position of Barbarian Indomitable might. Prefer the actual feature and limit prefix matches to the relevant progression variants. Add a test with an unrelated earlier prefix match. [Feature matching](../../../backend/app/services/sheet_resources.rb#L235)
2. **must-fix. The unlimited check loses finite values.** Rails accepted level 9,999 for Mudge's Rogue. With no maximum override, hit dice came back as `maximum: nil, unlimited: true`. The input is unusual, but violates two explicit requirements in brief item 5 once processed. Hit dice should have a maximum equal to class level and only the specified Rage rule can set the flag. Restrict sentinel interpretation to that rule and test a finite derived value of 9,999. [Maximum calculation](../../../backend/app/services/sheet_resources.rb#L45)

## Verification

I read both services in full at `827da4de3f76fb79f8b12f57a3691cc2aed20f65` and checked the step's changes since `72b1ac5`. I rolled back all changes to development rows.

- I compared the normalized resources and casting cards with Brenna, Alarra, Thorn and Vesper and checked all 54 spell paths' source IDs, cast levels and resource IDs. All 21 resources had `unlimited: false`. I checked that field separately because F5 adds it to the fixtures. Kethra and Mudge also matched the sparse examples.
- Mudge's legacy hit dice returned long rest. The official ring showed the manual and dawn phrases correctly. A homebrew item with the same key had no ring summary. Vesper's subclass Portent kept its description and position after I added the earlier manual Portent.
- Wild shape, Bardic inspiration, Indomitable and Mystic arcanum followed feature order with resources inserted in reverse order. The prefix collision above arose when I added a different feature with the same prefix.
- Brenna's Magic initiate card followed the Charisma overrides at DC 15 and +7. The two Ward origins linked to separate pools. At Warlock 11, Mass suggestion had no Pact Magic level, Hex had level 5 and the sixth-level Arcanum pool had one use.
- Rage gave six uses at 19 and a null maximum with the flag set at 20. Both zero and 9,999 as player overrides stayed finite. Unlinking Vesper's Wizard gave unknown slot maximums with the flag clear.
- The rewritten tests retain the seven path cases, both full override assertions and all 33 feature cases. All 14 service tests passed with 40 assertions. In-memory changes breaking class order, linked-spell eligibility, high-level progression, fixed spell stats, the unlimited flag, feature matching, Portent priority and ring timing each failed the relevant test.

## Brief, scope and handoff

The brief edits reflect the owner's decisions, the ring correction and the matching and tie rules. All step files are within the allowed paths. The handoff describes the changes and the seeded results accurately. Its output comparison held feature matching to the old rules, so it could not catch the ordering regression. Its earlier frontend count of 857 is stale. I used the supplied full check for this exact commit, which passed scope, 862 frontend tests and 196 backend tests with 1,168 assertions. Accessibility was skipped because no frontend files changed.

## Differences from the frames

There is no B5c comparison directory.

Open must-fix findings: 2
