# Handoff: step B5b

## What changed
Added `SheetCombatStats` to derive `armor_class`, `initiative` and walking `speed` as
`DerivedValue` hashes, reusing `SheetAbilities` for ability modifiers and half-proficiency
bonuses. Armor class handles light, medium and heavy armor, at most one shield, official SRD
unarmored formulas (Barbarian Unarmored Defense, Monk Unarmored Defense, Draconic Resilience) and
Fighting Style: Defense, plus `armor_class` overrides. Initiative combines Dexterity with
Remarkable athlete or Jack of all trades and leaves `override` nil until milestone 4. Walking speed
starts from the linked catalog race, applies the heavy armor Strength minimum penalty with the SRD
Dwarf exception, adds Barbarian Fast Movement and Monk Unarmored Movement, and honors
`overrides["speed"]["walk"]`. Updated `Character#effective_armor_class` to return a stored
`armor_class` override directly without loading associations, falling back to the calculated armor
class when no override is set.

Following owner review, simplified `SheetCombatStats` (185 to 144 lines) by factoring `shield_bonus`
into `armor_class`, collapsing unarmored formula candidates, normalizing `armor_category` once,
generalizing `srd_feature?` / `srd_record?`, tightening `armor_value` and `armor_speed_penalty`, and
skipping `half_bonus` when Dexterity is missing. Also compacted `SheetCombatStatsTest` (596 to 321
lines) and settled round-1 should-fix findings 4 and 6 (distinct shield bonuses in the two-shield
test and zero-query override short-circuit in `Character#effective_armor_class`).

## Choices the plan left open
- Ignore equipped items placed inside a container, manual items without catalog equipment, and
  non-SRD features or races with colliding `external_key` values.
- When several suits of armor are equipped at once, take the highest computable armor AC rather
  than stacking or depending on row order; when several shields are equipped, apply only the
  highest single shield bonus.
- When an active rule cannot be evaluated because required input is missing (Strength for an armor
  `str_minimum` on a non-Dwarf, proficiency bonus for an active half-proficiency initiative feature,
  or a linked SRD Monk class for active Unarmored Movement), return `nil` for `calculated` rather
  than guessing.

## Tried for real
Ran `bin/rails db:seed` against the development database and evaluated `SheetCombatStats` and
`Character#effective_armor_class` via `bin/rails runner` on all seven seeded characters. Compared
`armor_class`, `initiative` and `speed` directly against the four contract JSON files:
- Brenna Duskhollow: AC 13/13/nil, initiative +2/+2/nil, speed 30/30/nil, `effective_armor_class`
  13 (matches `brenna.json`).
- Alarra Vane: AC 19/18/19, initiative 0/0/nil, speed 30/30/nil, `effective_armor_class` 19
  (matches `alarra.json`).
- Thorn Grimsby: AC 18/18/nil, initiative +3/+3/nil, speed 25/25/nil, `effective_armor_class` 18
  (matches `thorn.json`).
- Vesper Quill: AC 14/14/nil, initiative +3/+3/nil, speed 25/25/nil, `effective_armor_class` 14
  (matches `vesper.json`).
- Kethra Ironsong (18), Mudge Tealeaf (15) and Orik Stonehand (14): sparse sheets returned
  `calculated: nil` with their stored AC overrides for `armor_class` and `effective_armor_class`,
  and `nil` for `initiative` and `speed`.

Also tested in-memory mutations on the seeded characters without writing to the database: clearing
Alarra's AC override dropped `effective_armor_class` to 18; lowering Alarra's Strength to 12 in
Chain mail reduced her speed to 20; lowering Thorn's Strength to 10 in Chain mail kept his Dwarf
speed at 25. After round-1 fixes, verified in a rolled-back transaction on seeded Alarra that
replacing her Chain mail with an equipped homebrew heavy armor row (`str_minimum: 13`, no
`armor_class`), linking official SRD Fast Movement, and setting Strength to 12 gave
`armor_class: { value: 19, calculated: nil, override: 19 }` and
`speed: { value: 20, calculated: 20, override: nil }`. No UI or endpoint changed, so no browser or
Android screenshots apply.

## Departures from the mockup or the plan
None.

## Least confident about
- Whether a character wearing two suits of armor at once should evaluate `str_minimum` across all
  equipped worn armors (as implemented) or only the armor providing the winning AC. In normal play
  only one suit of armor is equipped.
- `Character#effective_armor_class` short-circuits on stored overrides with zero queries, and
  instantiates `SheetCombatStats` when falling back to calculated AC; callers loading many
  characters without overrides will need `character_items: :equipment` and
  `character_features: { feature: :content_source }` preloaded.

## Must-fix findings
Round 1 reported four must-fix findings (1, 2, 3 and 5):
1. **Untested Monk AC cases:** Added `monk-unarmored-defense` with Wisdom 18 to the worn-armor
   test case (`armor_disables_unarmored_formulas`) and added `monk_missing_wis_falls_back` to check
   missing Wisdom falls back to `10 + DEX`.
2. **Untested non-heavy armor Strength minimum:** Added a homebrew medium armor with
   `str_minimum: 13` to the speed rule table for both a human (`20`) and an SRD Dwarf (`15`),
   verifying the Dwarf exception applies only to heavy armor.
3. **Untested multiclass Monk level:** Added a Monk 2 / Fighter 4 case
   (`monk_multiclass_uses_monk_level`) expecting speed `40` rather than `45` from total level 6.
5. **Worn armor without stored AC invisible to movement rules:** Updated
   `SheetCombatStats#equipped_armor_equipment` to admit any equipped, uncontained catalog equipment
   with a present `armor_category` string or valid `armor_class` hash, guarding `armor_value` and
   `shield_bonus` when `armor_class` is absent. Added tests for AC-less heavy armor and AC-less
   shields across Fast Movement, Strength penalties, Monk Unarmored Movement, and unarmored AC.

Round-1 should-fix findings 4 and 6 were also settled during owner review:
4. **Two-shield bonus tie:** Changed the two-shield test case to pair a `+2` shield with a `+3`
   homebrew tower shield, verifying the highest single shield bonus (`+3`) is applied.
6. **Stored AC override queries:** Short-circuited `Character#effective_armor_class` on
   `overrides["armor_class"]` (preserving `0` overrides) and added `assert_no_queries` coverage on
   a reloaded character.

## Checks
`env BUNDLE_FROZEN=true bin/check-step B5b` passed scope, frontend (73 suites, 849 tests, CSpell 0
issues) and backend (182 tests, 1,128 assertions, RuboCop, bundler-audit, Brakeman and seeds).
Accessibility skipped because no frontend files changed. Size: 149 lines added against about 125
expected.      Comparison page: none (backend-only step).
