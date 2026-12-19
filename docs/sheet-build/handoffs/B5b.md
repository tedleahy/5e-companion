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
`overrides["speed"]["walk"]`. Updated `Character#effective_armor_class` to fall back to the
calculated armor class when no override is set.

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
speed at 25. No UI or endpoint changed, so no browser or Android screenshots apply.

## Departures from the mockup or the plan
None.

## Least confident about
- Whether a character wearing two suits of armor at once should evaluate `str_minimum` across all
  equipped worn armors (as implemented) or only the armor providing the winning AC. In normal play
  only one suit of armor is equipped.
- `Character#effective_armor_class` instantiates `SheetCombatStats` on each call; fine for single
  character reads, though callers loading many characters without overrides will need
  `character_items: :equipment` and `character_features: { feature: :content_source }` preloaded.

## Must-fix findings
None yet.

## Checks
`env BUNDLE_FROZEN=true bin/check-step B5b` passed scope, frontend (73 suites, 849 tests, CSpell 0
issues) and backend (182 tests, 1,124 assertions, RuboCop, bundler-audit, Brakeman and seeds).
Accessibility skipped because no frontend files changed. Size: 176 lines added against about 125
expected.      Comparison page: none (backend-only step).
