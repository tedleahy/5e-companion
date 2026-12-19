# Handoff: step B5c

## What changed
`SheetResources` derives resource maximums (hit dice, Pact magic slots and levels, single-class and
5e multiclass spell slots, and SRD class feature resources), orders resources per the plan's
resource order rule, and produces the Play tab's resource summary lines. `SheetCasting` builds
class and non-class `spellcasting` cards (including Warlock Pact magic, preparing counts and
limits, and linked `resource_ids`) and resolves per-path casting statistics, `cast_at_level`, and
`uses_resource_id` for B6a, B6b and B7.

## Choices the plan left open
- Cap class and multiclass spell slot progression lookups at level 20 when a class or combined
  caster level exceeds 20, since the SRD tables end at 20 and levels above 20 produce a warning.
- Match class feature resources to `CharacterFeatures` for ordering and manual description fallback
  (such as Portent) by SRD catalog feature key prefix or case-insensitive saved name, choosing the
  earliest match by `[position, id]` so results do not depend on database load order.
- Group non-class ability-casting spell paths by origin `(kind, source_key, external_key)`,
  mapping `feat` to `feature`/`Feat`, `feature` to `feature`/`Feature`, `race`/`subrace` to
  `race`/`Trait`, `item` to `item`/`Item`, and `manual` to `manual`/`Manual`.
- Emit `"Half recovered on a long rest"` for hit dice when neither `state["hit_die"]` nor a linked
  `catalog_class` supplies a die size (such as Mudge), instead of falling back to plain `"Long rest"`.
- Spell out counts 1 through 10 as English words (`one`–`ten`) in resource summaries, using digits
  above 10.

## Tried for real
Ran `bin/rails db:prepare db:seed` against the local development database and verified both services
via `bin/rails runner`, comparing normalized `resources`, `spellcasting`, and every spell path's
`casting_source_id`, `cast_at_level` and `uses_resource_id` against all four contract fixtures in
`contracts/character-sheet/`:
- Brenna: 5 resources, 2 casting cards (Pact magic DC 15/+7, Magic initiate DC 12/+4), 14 spell
  paths (including Warlock `cast_at_level: 3`, feat Cure wounds `cast_at_level: 1` linked to Magic
  initiate, and ring Cure wounds `casting_source_id: null`, `cast_at_level: 2` linked to Ring of
  spell storing) — exact match.
- Alarra: 6 resources, 1 casting card (Cleric level 7, DC 15/+7, prepared 11/11 with 7 always
  prepared), 22 spell paths — exact match.
- Thorn: 3 resources, 0 casting cards, 0 spell paths — exact match.
- Vesper: 7 resources (including Wizard and Rogue hit dice in class order, Arcane recovery and
  Portent), 1 casting card (Wizard level 5, DC 14/+6, prepared 8/8), 18 spell paths — exact match.
- Kethra (sparse): `spellcasting: []`, 1 resource (`Lay on hands`, 15/15, `summary: null`).
- Mudge (sparse): `spellcasting: []`, 1 resource (`Hit dice`, 1/4, `"Half recovered on a long rest"`).

No UI changed, so no Android screenshots or comparison frames were needed.

## Departures from the mockup or the plan
None.

## Least confident about
The step added 524 lines of service code against the brief's 240-line estimate. The brief combined
both `SheetResources` (311 lines: 20-level multiclass slot table, 13 SRD class resource maximums,
plan-rule ordering, and all fixture/SRD resource summaries) and `SheetCasting` (213 lines: class
cards, preparation math, non-class origin grouping, and 3-tier per-path casting resolution for
B6a–B7). Worth looking closely at `SheetResources#matching_feature` and `linked_spell_summary` for
any edge cases with custom/manual resources that happen to share names or origins with features or
spells.

## Must-fix findings
None yet.

## Checks
`bin/check-step B5c` passed scope, frontend (73 suites, 849 tests, 0 spelling issues) and backend
(186 tests, 1,137 assertions, RuboCop, Brakeman, bundler-audit and seed replant). 524 lines added
against 240 expected. Accessibility skipped because no frontend files changed. Used
`BUNDLE_FROZEN=true` so Bundler does not modify `Gemfile.lock`. No comparison page needed.
