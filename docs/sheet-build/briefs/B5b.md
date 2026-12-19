# Step B5b: Armor class, initiative and speed

Milestone branch: feature/sheet-m1     Step branch: sheet-m1/B5b-armor-initiative-speed
Implementer: Gemini 4 Neon on Antigravity, high effort
Reviewer: GPT-6.2 Sol, high effort
Depends on: 1.1, B1 through B4, B5a
Expected size: about 125 lines of code, not counting tests

## Goal
Derive armor class, initiative and walking speed as `DerivedValue` hashes for B7 and later steps,
matching all four contract fixtures and sparse sheet behavior, and wire
`Character#effective_armor_class` to fall back to the calculated armor class when no override is set.

## Must be true when it's done
1. Armor class derives from equipped, uncontained catalog armor and at most one equipped,
   uncontained shield: light armor adds full Dexterity, medium armor adds Dexterity capped by
   `max_bonus` (while keeping negative modifiers), heavy armor ignores Dexterity even when the score
   is missing, and a shield adds its `base` bonus to a known armor class without acting as a
   standalone base (all four fixtures, data-model.md).
2. Unarmored characters calculate `10 + DEX` when Dexterity is known, or `nil` when missing
   (Kethra). Official SRD unarmored formulas apply only while wearing no armor: Barbarian Unarmored
   Defense (`10 + DEX + CON`, shield allowed), Monk Unarmored Defense (`10 + DEX + WIS`, no shield),
   and Draconic Resilience (`13 + DEX`, shield allowed), taking the highest computable formula.
   Official SRD Fighting Style: Defense adds `+1` once while wearing armor (not shield alone).
3. Armor class preserves `calculated` and `override` (`overrides["armor_class"]`) separately, using
   the override as `value` when present, including `0`, even when `calculated` is `nil` (Alarra,
   Kethra and the contract's `DerivedValue`).
4. `Character#effective_armor_class` returns the `armor_class` override when set, otherwise falls
   back to the calculated armor class, or `nil` when neither is available (plan B5b).
5. Initiative adds `SheetAbilities#half_bonus("dex")` to the Dexterity modifier when known, covering
   Remarkable athlete (rounded up) and Jack of all trades (rounded down) without stacking, returning
   `nil` when Dexterity is missing or when an active half-proficiency feature lacks a known
   proficiency bonus, and always leaving `override` `nil` (all four fixtures, Thorn's `+3`,
   Kethra, gap 4).
6. Walking speed starts from the linked catalog race's `walking_speed`, or `nil` when the character
   has no linked race (Kethra and character-sheet-plan.md). Equipped armor whose `str_minimum`
   exceeds Strength reduces speed by 10 feet (clamped at 0), except for an official SRD Dwarf
   wearing heavy armor; missing Strength with an unmet minimum leaves speed `nil`.
7. Official SRD Barbarian Fast Movement adds `+10` feet when not wearing heavy armor, and official
   SRD Monk Unarmored Movement adds the Monk level's `unarmored_movement` bonus from the SRD Monk
   class table when wearing neither armor nor a shield (or leaves speed `nil` if active without a
   linked SRD Monk class). Walking speed preserves `calculated` and `override`
   (`overrides["speed"]["walk"]`) separately, honoring an override of `0`.

## Choices the plan left open
- Ignore equipped items placed inside a container, manual items without catalog equipment, and
  non-SRD features with colliding keys.
- When several suits of armor are equipped at once, take the highest computable armor AC rather
  than stacking or depending on row order; when several shields are equipped, apply only the
  highest single shield bonus.
- When an active rule cannot be evaluated because required input is missing (Strength for an armor
  `str_minimum` on a non-Dwarf, proficiency bonus for an active half-proficiency initiative feature,
  or a linked SRD Monk class for active Unarmored Movement), return `nil` for `calculated` rather
  than guessing.

## Needs the plan owner
None

## Allowed paths
```allowed
backend/app/services/sheet_combat_stats.rb
backend/app/services/sheet_combat_stats/**
backend/test/services/sheet_combat_stats_test.rb
backend/app/models/character.rb
backend/test/models/character_test.rb
docs/sheet-build/**
```

## Not in this step
Initiative overrides (milestone 4, gap 4), temporary spell or effect modifiers such as Mage armor,
Shield of faith, conditions, exhaustion and Wild Shape (milestones 3 and 5), magic-item prose
bonuses (handled via overrides per data-model.md), non-walking movement modes, casting/resources
(B5c), attacks/actions/summaries (B6), and the sheet endpoint or golden request test (B7).
