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
Round 1 had none. On 21 December the plan owner asked for both should-fix findings to be fixed, and,
once B6b had merged, for the duplication between this step, B6b and the existing services to go too:

1. **Duplicated rule handlers (should-fix 1).** `SheetFeatures#rule_summary` is now the only place
   that writes the class-scaled feature lines. `SheetActions::FeatureRules` calls it for Preserve life,
   Dark One's blessing, Sneak attack and Second wind, which drops the Second wind's `, short rest` and
   adds what's left. Actions now says "1 temporary hit point" like the Character tab. A new
   `SheetActionsTest` case pins the two lines together. `FeatureRules#order` now uses
   `SheetFeatures#display_positions`, the Character tab's order, as the plan's Actions rule says. That
   removes its copy of the lookup that finds a subclass owner by resource name. The Actions golden
   tests pass unchanged.
2. **Code that never runs (should-fix 2).** I removed the level formula behind Sneak attack. Arcane
   recovery now calls the shared `SheetResources#arcane_recovery_levels`. Its formula fallback stays
   because it does run there, for a manual Wizard class with an Arcane recovery resource. I also
   removed the range clause in `SheetItems#weapon_summary`, then restored it: GPT-6.3 Astra's review of
   the fixes showed that a homebrew ranged weapon with neither ammunition nor thrown needs it, such as
   a Force launcher, `1d8 force, 30/90 ft`. A regression test covers it now.
3. **Number words.** A new `SheetText` module holds `NUMBER_WORDS`, `count_word`, `quantity` and
   `uses_line`. `SheetResources`, `SheetActions`, `SheetSpellRoll` (projectiles and Eldritch blast's
   beams) and `SheetFeatures` all use it, and `SheetResources::NUMBER_WORDS` is gone.
4. **Summary manifest lookups.** `SheetActions::Srd.manifest(type, key)` returns a row's
   `summaries.yml` entry, or `{}`. It replaces the seven `SrdImporter::SUMMARIES.dig` calls in
   `SheetActions`, `SheetAttacks`, `SheetSpellRoll`, `SheetResources` and `SheetItems`.
5. **SheetResources duplication.** `SheetResources` now exposes `srd_class`, `level_row`,
   `class_specific`, `class_maximum`, `arcane_recovery_levels` and `class_feature_line`. The last one
   writes the Pact magic, Channel divinity, Action surge and Second wind lines for both Resources and the
   Character tab. Resources passes the pool's maximum and rest. The Character tab passes the class
   table's maximum, falling back to the feature key, and `short rest`. `SheetFeatures` no longer has its
   own level table, class index or count helpers.

GPT-6.3 Astra, at medium effort, reviewed these fixes. It found the range regression above and one
should-fix: `class_maximum` only wrapped `class_feature_maximum`. Both are fixed, and
`class_feature_maximum` is folded into `class_maximum`.

The plan owner then asked for the dense parts of `SheetFeatures` to be made easier to read. Feature
groups are now a `Group` value object (`key`, `kind`, `label`, `sort`), with one helper per group kind
and per label in place of the hashes, zero-padded sort arrays and nested ternaries. `rule_summary`
sends each rule to its own private method, uses a `SHARED_LINES` table for the lines Resources shows
too, and reads named regex captures in place of `$1`. The expertise tools list and
`FeatureRules#turn_undead` are split into named helpers. Behavior is unchanged: the golden tests pass,
and the seeded Character tab output is identical.

The brief's allowed paths now list the files outside B6c that this touched, with a note saying why.
Seeded output for all seven characters is unchanged.

## Checks
`bin/check-step B6c` passed after the plan owner's changes and the follow-up review: scope, frontend,
backend (258 Rails tests, RuboCop, Brakeman, Bundler Audit, seeds). Accessibility was skipped because
nothing in the frontend changed. Size is 577 production lines added against the milestone, up from
359. The readability refactor added most of the latest growth, in helper method headers and comments. The logic got smaller, but the newly public `SheetResources` methods and `SheetText` carry
YARD docs, and rewritten lines in existing files count as added. Comparison page: not applicable.
