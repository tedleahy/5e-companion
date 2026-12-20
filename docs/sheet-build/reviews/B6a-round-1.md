# B6a review, round 1

Reviewed `952281dde50608c15ad932f09e2e44ad122e1734` against `origin/feature/sheet-m1`.

## Questions for you

None.

## Review summary

Checked the brief against the plan, the tests against the brief (20 deliberate code changes, of which 16 went unnoticed), and the code against all seven seeded characters plus edge cases in rolled-back transactions. All four fixtures match. Scope, frontend and backend checks pass. **8 must-fix, 4 should-fix, no questions.**

Must-fix:

- Dueling treats a weapon on the belt as wielded. Thorn loses the +2 on Warhammer by hanging a Dagger on the belt.
- A warlock with Thirsting blade attacks twice but gets no Attack row.
- Concentrating on most SRD spells with a repeat action adds no row, such as Hunter's mark, Call lightning, or Vesper's own Detect thoughts.
- Opportunity attack offers Shocking grasp when the character has no melee weapon.
- A manual attack's saved save DC never reaches the sheet.
- A limited spell that takes minutes or hours to cast is listed as an action, such as Find familiar from Magic initiate.
- Produce flame has no range, so its attack row has no distance.
- Eight behaviors the brief requires can break without a test failing.

Should-fix:

- Limited spell rows say `60 feet` where the sheet says `60 ft`, and say False life heals.
- A finesse weapon still shows a bonus when Dexterity is missing.
- Manual range text with both a reach and a thrown range gives the wrong distances, and other manual actions lose their saved numbers.
- The "is this an SRD record" check is written out six times in the new code.

## Brief against the plan

The brief has one commit, so nothing was changed to fit the code. I took the Implementer and Reviewer lines as given. It covers the attack table, action grouping, spell order, casting level and fixture rules, and it leaves B6b, B6c and B7 work out correctly. Two lines are narrower than the plan, and findings 2 and 3 are the results:

- The plan gives an Attack row "when the character makes more than one attack per Attack action". The brief says only "Extra attack".
- The plan gives a concentration row when the spell's "rules give it a recurring action, like Hex". The brief repeats that, but neither it nor the handoff says that only four SRD spells and the demo Hex are covered.

The choices listed under "Choices the plan left open" are reasonable defaults. None needed the plan owner.

## Code and real-app findings

I reproduced every finding in this section against the seeded development data, in transactions that were rolled back.

1. **must-fix. Dueling counts weapons on the belt as wielded.** `Dueling` checks `weapons.one?(&:equipped)`, but `equipped` also covers the `belt` slot, as on Brenna's Dagger and Alarra's Mace. I gave Thorn a Dagger with `equipped_slot: "belt"`. Warhammer, still the only weapon in hand, dropped from 1d8+6 to 1d8+4. The reverse also happens: with Warhammer moved to the belt and nothing in hand, it still showed 1d8+6. The brief says "sole wielded", so the test is whether a weapon is in hand. `backend/app/services/sheet_attacks.rb:44`
2. **must-fix. Thirsting blade gives no Attack row.** I added the SRD's `eldritch-invocation-thirsting-blade` to Brenna, who is Warlock 6 with Pact of the blade. Its text says the character can attack with the pact weapon twice on the Attack action. The actions had no `attack` row, because the match covers only the `extra-attack` keys. `backend/app/services/sheet_actions.rb:38`
3. **must-fix. Most spells with a recurring action get no row while concentrated on.** `recurring_summary` exists only for Flaming sphere, Moonbeam, Heat metal and Arcane sword. I made Vesper concentrate on Detect thoughts, which is seeded and prepared and can be refocused as an action each turn. No spell row appeared. Hunter's mark and Call lightning on Brenna gave none either. Hunter's mark moves as a bonus action exactly as Hex does. Other SRD spells with the same gap include Vampiric touch, Flame blade, Gust of wind, Levitate, Animate objects, Arcane hand, Telekinesis, Eyebite and Sunbeam. Each needs a manifest line with its action cost. `backend/config/srd/summaries.yml:62`, `backend/app/services/sheet_actions.rb:56`
4. **must-fix. Opportunity attack can name a spell.** It takes the first attack with a `reach`, and a Touch cantrip gets a reach of 5. I removed Vesper's Dagger and added Shocking grasp. The row read "Shocking grasp, +6 to hit". An opportunity attack can't be used to cast a cantrip, and the brief says to omit the row without a melee attack. `backend/app/services/sheet_actions.rb:111`
5. **must-fix. A manual attack's save DC is dropped.** `CharacterAction` stores `save_dc`, and the brief has manual attacks lead with their saved numbers. I added "Breath weapon" to Thorn with range "15 ft cone", save DC 14 and 3d6 fire. The row had no attack bonus, no save and no mention of DC 14. The handoff notes that the contract's `save` needs an ability, but the number can still go in `summary`. `backend/app/services/sheet_attacks.rb:25`
6. **must-fix. Spells with long casting times are listed as actions.** `casting_time` turns everything except bonus actions and reactions into `action`. I gave Brenna's Magic initiate feat Find familiar, a common pick. The sheet listed it under Action with the summary "10 feet", though it takes an hour to cast. Alarm and Identify (1 minute) and Prayer of healing (10 minutes) go the same way. The row needs to state the casting time. `backend/app/services/sheet_actions.rb:67`
7. **must-fix. Produce flame has no distance.** Its catalog range is `Self`, so the row has null `reach` and null `range`. The app's `attackLine` then has nothing to write, although the flame is thrown up to 30 ft. This is the SRD druid's main damage cantrip. `backend/app/services/sheet_attacks.rb:118`
8. **should-fix. Limited spell summaries have wrong units and a wrong verb.** They copy the catalog's range, so Hellish rebuke reads "60 feet" and Healing word "60 feet, heals 1d4+1". Every other line on the sheet uses `ft`. False life reads "Self, heals 1d4+4", but it gives temporary hit points. With Disciple of life it becomes "heals 1d4+4+3", a bonus that doesn't apply to it. `backend/app/services/sheet_actions.rb:78`, `backend/app/services/sheet_spell_roll.rb:33`
9. **should-fix. Finesse ignores a missing Dexterity.** With Brenna's Dexterity cleared, Dagger showed +3 to hit from Strength alone. With Strength cleared instead, it showed no bonus. The better of two scores is unknown when either is missing, and the brief says unknown bonuses stay nil. `backend/app/services/sheet_attacks.rb:66`
10. **should-fix. Free-text manual details are misread or lost.** Range "5 ft, thrown 20/60 ft" became normal 5 and long 20, so the app would show "5/20 ft". Range "Melee" gave neither reach nor range. A manual bonus action saved with +7 to hit, 1d6 slashing and 5 ft came out with a null summary. `backend/app/services/sheet_attacks.rb:17`, `backend/app/services/sheet_actions.rb:101`
11. **should-fix. The SRD identity check is repeated.** `content_source.reference_key == SrdImporter::SOURCE_KEY` appears at `sheet_attacks.rb` lines 45, 71 and 122, `sheet_actions.rb` line 27, and `sheet_spell_roll.rb` lines 13 and 64, with the demo Hex UUID as a separate case at `sheet_actions.rb` line 48. `SheetActions#srd_key` already does the job. Moving it somewhere all three services can call would reduce the other five to one call each, and would give `feature_keys` and `@keys` one shared list of SRD feature keys.

## Tests against the brief

I made 20 deliberate changes, one at a time, in a scratch copy with its own test database, and ran both service test files against each. Sixteen passed. The scratch copy and its databases are removed.

12. **must-fix. Behavior the brief requires has no test that would catch it breaking.** Each change below left all 13 tests passing:
    - **Item 1, Dueling:** adding the two damage to a ranged weapon, or to a two-handed one.
    - **Item 1, finesse:** always using Dexterity, instead of the better score.
    - **Item 1, manual attacks:** dropping the range of a ranged manual attack, or treating any single distance as melee reach.
    - **Item 2, order:** sorting recurring leveled spells by name alone. Both spells in the test are 2nd level.
    - **Item 3, Extra attack:** removing the Barbarian, Monk, Paladin and Ranger features.
    - **Item 4, dedicated uses:** rolling from the oldest path, instead of the one with its own uses.
    - **Item 4, action cost and concentration:** listing every limited spell as an action, or marking a recurring spell Active while the character concentrates on a different one.
    - **Item 5, feature order:** sorting by row id instead of class, group and position, or leaving the group out.

    Four more survived but matter less: the minimum of 1 on Dark One's blessing, a homebrew feature that shares a Dueling key, a character with a weapon but no class levels, and a finesse weapon with one score missing (finding 9).

The other four changes were caught. The fixture tests cover names, order, summaries, marks and IDs for all four characters, and Kethra's sparse sheet is covered.

### Tried for real

Both services ran through the development Rails runner for all seven seeded characters. The row counts and the examples in the handoff's "Tried for real" section all reproduced: Brenna 5 and 7, Alarra 3 and 6, Thorn 2 and 5, Vesper 4 and 6, and only Common actions for Kethra, Mudge and Orik. Every SRD weapon matched its specific proficiency name, including the reversed crossbow names.

## Checks, scope and handoff

- `bin/check-step B6a` passed scope, frontend and backend (210 Rails tests, 1,232 assertions). Accessibility was skipped because the diff has no frontend changes.
- All nine changed paths are allowed, so nothing can collide with a parallel step. The 432 added lines are under the brief's estimate of 520.
- The handoff matches the diff. It is open about the free-text range, the missing save and the Hex UUID. It doesn't mention that most SRD recurring spells have no manifest line (finding 3).
- No screen or component changed, so Android screenshots don't apply.

## Differences from the frames

`docs/sheet-build/comparison/B6a/` doesn't exist, and B6a has no entry in `frames.json`.

Open must-fix findings: 8
