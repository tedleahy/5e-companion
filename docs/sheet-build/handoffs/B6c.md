# Handoff: step B6c

## What changed
Added read-only Character feature grouping and Gear item row builders (`SheetFeatures` and
`SheetItems`) for B7, plus SRD container flags in `backend/config/srd/summaries.yml` under
`equipment`. All four seeded characters' `feature_groups` and `items` match their golden contract
fixtures in order and content after normalizing ids. No warning checks were added, because
milestone 1 sends no warnings.

## Choices the plan left open
- Derive class-scaled feature summaries (Pact magic, Dark One's blessing, Channel divinity, Destroy
  undead, Preserve life, Second wind, Action surge, Extra attack, Arcane recovery and Sneak attack)
  from the owning class's level and SRD level table, falling back to the feature key when no class
  row matches. That keeps Character tab lines in sync when a class levels up.
- Format Dark One's blessing with singular `point` at 1 (`1 temporary hit point after dropping a
  foe`) and plural `points` above 1.
- Build Expertise summaries from effective-expertise skills first (in skill order, preserving
  sentence-case skill names) followed by tools (lowercasing the leading capital, such as
  `thieves' tools`), joined with commas and `and` without a serial comma; return `nil` when no
  skill or tool has expertise.
- Nest a feature or trait under its catalog parent only when the top-level parent row is present in
  the same group, so Eldritch invocations nests Brenna's invocations while Pact of the blade and
  Fighting style: Dueling stay top-level.
- Flag standard SRD container equipment in `backend/config/srd/summaries.yml` (`equipment` section)
  with `is_container: true` so empty containers still report `is_container: true` and `"Empty"`,
  while any item holding contained items is also treated as a container (`"1 thing inside"` /
  `"N things inside"`).
- Derive Ring of spell storing's line from its rarity and the linked item resource found via
  `SheetResources#resource_ids_for_origin` (`"Rare. 3 of 5 levels stored."`, omitting `"of N"`
  without a maximum and returning `"Rare"` without a linked resource).
- Fall back on non-armor, non-weapon, non-container items from catalog `summary` to `notes` to
  grant origin (`"From the <Name> background"`, `"From the <Name> feat"`, `"From <Name>"` for
  class, subclass and ancestry; `nil` for manual origins).

## Tried for real
Ran `SheetFeatures` and `SheetItems` through `bin/rails runner` against the seeded development
database for all seven characters:
- Brenna: 5 feature groups (Warlock 6 with 3 invocations nested under Eldritch invocations, The
  Fiend, Half-elf, Acolyte background, Feat taken at level 4) and 12 items including `Ring of spell
  storing` (`"Rare. 3 of 5 levels stored."`), `Backpack` (`"5 things inside"`), and `Prayer book`
  (`"From the Acolyte background"`).
- Alarra: 4 feature groups (Cleric 7, Life domain, Human, Acolyte background) and 12 items
  including `Chain mail`, `Shield`, `Mace`, `Backpack` (`"4 things inside"`), and `300 gp diamond`
  (`"Material for Revivify"`).
- Thorn: 3 feature groups (Fighter 8, Champion, Mountain dwarf) and 6 items including `Warhammer`
  (`"1d8 bludgeoning, versatile 1d10"`), `Handaxe`, and `Explorer's pack`.
- Vesper: 4 feature groups (Wizard 5, Divination, Rogue 2 with Expertise reading `"Double
  proficiency on Investigation and thieves' tools"`, Rock gnome) and 11 items including `Light
  crossbow` (`"1d8 piercing, ammunition 80/320 ft, loading, two-handed"`) and `Backpack` (`"3 things
  inside"`).
- Mudge: 1 feature group (`Other`, holding his manual `Sneak attack` row from the list seed) and 0
  items. Kethra and Orik: 0 feature groups and 0 items.

No endpoint exists yet (B7), and no screen changed, so no comparison page or Android screenshots
apply.

## Questions for you
None.

## Departures from the mockup or the plan
None.

## Least confident about
- `SheetItems` identifies Ring of spell storing's resource by its SRD equipment origin. If a
  character later owns two separate Rings of spell storing with separate resources, both would
  currently match the first resource carrying that equipment origin.
- `SheetFeatures` derives class-scaled summaries from the SRD class level table rather than any
  resource `maximum_override`, so a player overriding Channel divinity or Pact magic maximums on
  Resources would not see that override reflected in the Character tab's static feature description.

## Must-fix findings
None yet.

## Checks
`bin/check-step B6c` passed scope, frontend (959 Jest tests, lint, typecheck, format, spell,
routes) and backend (243 Rails tests, RuboCop, Brakeman, Bundler Audit, seeds). Accessibility
skipped for no frontend changes. 359 production lines added (brief expects about 260).
Comparison page: not applicable (no frontend or mockup changes).
