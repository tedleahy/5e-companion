# Handoff: step B5c

## What changed
`SheetResources` derives resource maximums (hit dice, Pact magic slots and levels, single-class and
5e multiclass spell slots, and SRD class feature resources), normalizes hit dice `reset_on` to
`long_rest`, orders resources per the plan's resource order rule, and produces resource summaries
(reading static catalog resource lines from `backend/config/srd/summaries.yml` by full SRD catalog
identity). `SheetCasting` builds class and non-class `spellcasting` cards (including Warlock Pact
magic, preparing counts and limits, and linked `resource_ids`) and resolves per-path casting
statistics, `cast_at_level`, and `uses_resource_id` for B6a, B6b and B7.

## Choices the plan left open
- Cap class and multiclass spell slot progression lookups at level 20 when a class or combined
  caster level exceeds 20, since the SRD tables end at 20 and levels above 20 produce a warning.
- Return a `nil` maximum for unknown maximums and level-20 unlimited Barbarian Rage, instead of
  leaking the SRD `9999` sentinel. `unlimited` tells them apart, as the plan owner decided on
  20 December 2026 (review finding 3). It's false when the player set their own maximum.
- Match class feature resources to `CharacterFeatures` for ordering and manual description fallback
  (such as Portent) by SRD catalog feature key or case-insensitive saved name. The feature key is the
  resource key with dashes, and can end in a level, count, die or challenge rating. Class and subclass features win over manual ones with the same name,
  then the earliest match by `[position, id]`, so results do not depend on database load order.
- Group non-class ability-casting spell paths and link their origin resources by full grant origin
  identity `(kind, content_type, source_key, external_key)`, mapping `feat` to `feature`/`Feat`,
  `feature` to `feature`/`Feature`, `race`/`subrace` to `race`/`Trait`, `item` to `item`/`Item`,
  and `manual` to `manual`/`Manual`.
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

After round 1 fixes, re-verified all four fixtures and reproduced every reviewer scenario in a
rolled-back transaction against the seeded database: Mudge's legacy `short_rest` hit dice emitted
`reset_on: "long_rest"`; a homebrew item sharing `magic-items/ring-of-spell-storing` returned
`summary: nil`; overriding all three of Brenna's Magic initiate paths to `cha` updated the card to
`cha`, DC 15, +7; raising Brenna to Warlock 11 with 6th-level `mystic_arcanum` Mass suggestion
returned `cast_at_level: nil`; adding Barbarian 20 Rage to Thorn returned `maximum: nil`; and adding
both a feat and an item grant with external key `ward` in the demo homebrew source kept their cards
and `uses_resource_id` links isolated.

No UI changed, so no Android screenshots or comparison frames were needed.

## Departures from the mockup or the plan
None.

## Least confident about
The step is still over the brief's 240-line estimate after the simplification below, because the
brief combined `SheetResources` and `SheetCasting`. The `unlimited` flag isn't in
the contract type or fixtures until F5 merges, so B7 needs both steps.

## Must-fix findings
Updated `docs/sheet-build/briefs/B5c.md` in its own commit (`3877ab3`) for findings 1, 2, 7, 8 and 9
(adding the hit-die reset rule, `backend/config/srd/summaries.yml` to allowed paths and static
resource summary rules, Mystic Arcanum exclusion, level-20 unlimited Rage handling, and 4-tuple
origin identity), then fixed all eight must-fix findings in `8a0871b`:
1. **Hit-die reset rule:** `SheetResources` now always emits `reset_on: "long_rest"` for `hit_dice`
   rows, including legacy `short_rest` rows; covered in `SheetResourcesTest`.
2. **Static resource summary manifest:** Added `magic-items/ring-of-spell-storing` `resource_summary`
   to `backend/config/srd/summaries.yml` and replaced `ring_of_spell_storing?` with a manifest
   lookup requiring `source_key == SrdImporter::SOURCE_KEY`, `content_type`, and `external_key`;
   added a homebrew same-key negative test in `SheetResourcesTest`.
4. **Class order and linked-spell eligibility tests:** Added an out-of-order two-caster class test
   and an unlinked class whose only casting evidence is a linked spell in `SheetCastingTest`.
5. **High-level slot and Mystic Arcanum coverage:** Expanded the spell-slot table test to slots 1–9
   (covering single-class and multiclass high-level unlocks and distinguishing level 20 from 19 on
   7th-level slots) and tested Mystic Arcanum tiers 6 through 9 in `SheetResourcesTest`.
6. **Non-class card ability override:** `SheetCasting#build_non_class_card` now uses the paths'
   effective ability when they agree (including overrides) instead of preferring the un-overridden
   column; covered in `SheetCastingTest`.
7. **Mystic Arcanum `cast_at_level`:** `SheetCasting#effective_cast_at_level` excludes
   `mystic_arcanum` paths and spells above the Pact Magic slot level; covered with a Warlock 11
   6th-level `mystic_arcanum` test in `SheetCastingTest`.
8. **Level-20 Barbarian Rage sentinel:** `SheetResources` returns `nil` when SRD Rage reports the
   `9999` unlimited sentinel; added Barbarian 19 and 20 boundary tests in `SheetResourcesTest`.
9. **Full origin identity for resource links:** Both `SheetResources` and `SheetCasting` now match
   grant origins by `[kind, content_type, source_key, external_key]`; added a feat-vs-item collision
   test sharing `source_key` and `external_key` in `SheetCastingTest`.

Left question 3 for the plan owner, who answered it after round 2.

## After round 2
The plan owner asked for a simplification pass and for should-fix 10 to be fixed.
- **Simplification:** Both services are shorter with the same output. `casting_stat` replaces five
  casting helpers, each kind of card lives in one ordered hash, and code that only served unsaved
  rows is gone. Both services now expect saved rows, or test rows with ids where order matters.
  `slot_level` and `derived_maximum` are private, and `effective_maximum` is inlined.
- **Round 2 regression:** The ring's manifest line is now `Stored levels`, and the service adds the
  row's own reset timing. A ring with `reset_on: "dawn"` gives `Stored levels, at dawn`.
- **Should-fix 10:** A manual feature no longer lends its description or position to a class
  resource when a class or subclass feature has the same name.
- **Feature order:** Wild shape, Bardic inspiration, Indomitable and Mystic arcanum did not match
  their SRD features, so they sorted after every matched class resource. They now follow feature
  order.

The old and new services gave equal results for 3,000 random characters, with feature matching held
to the old rules, and for every seeded character. The three new tests fail on the old services.

The branch then merged `feature/sheet-m1`, including B5b and the review summary workflow, with no
conflicts.

The plan owner then answered question 3, so each resource now has `unlimited`. F5 makes the matching
change to the contract type, the fixtures and the sheet.

The branch then merged `feature/sheet-m1` again for the "Questions for you" rule, with no conflicts.
GPT-6.2 Sol did review rounds 1 and 2. The plan owner asked for GPT-6.3 Astra for round 3, so the
brief's `Reviewer:` line changed.

## After round 3
Round 3 found two must-fix bugs, both from the simplification. Each has a test that failed before its fix.
- **Feature order:** A resource matched any SRD feature whose key started with its own, so Ki could take
  the position of Ki empowered strikes, and Indomitable that of Indomitable might. The rest of the key
  now has to be a level, count, die or challenge rating. Across the SRD, the features that no longer
  match are those two and four Channel divinity options, such as Turn undead.
- **Unlimited:** Any derived maximum of 9,999 counted as unlimited. Now only Rage's does.

Every seeded character gives the same resources as before the fixes, and Brenna, Alarra, Thorn and
Vesper still match their fixtures.

## Checks
`bin/check-step B5c` passed scope, frontend (73 suites, 857 tests, 0 spelling issues) and backend
(196 tests, 1,168 assertions, RuboCop, Brakeman, bundler-audit and seed replant). 416 lines added
against 240 expected. Accessibility skipped because no frontend files changed. Used
`BUNDLE_FROZEN=true` so Bundler does not modify `Gemfile.lock`. No comparison page needed.
