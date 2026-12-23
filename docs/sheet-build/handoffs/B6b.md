# Handoff: step B6b

## What changed
Added `SheetSpells` to build the read-only Spells tab list in contract order with grouped paths,
marks, and spell summaries, and extended `SheetSpellRoll` with Spells tab damage summaries,
projectile scaling (`scorching-ray` and `magic-missile`), alignment-based `spirit-guardians`
damage type, and `summaries.yml` exclusions (`omit_summary_damage`) for spells whose damage is
carried by another attack or mishap. B7 can pass shared `SheetAbilities`, `SheetResources`, and
`SheetCasting` instances into `SheetSpells.new(character, ...)` so `casting_source_id` and
`uses_resource_id` align with the rest of the sheet.

## Choices the plan left open
- Sort level-less custom spells after leveled spells (matching the app's "Other spells" group) and
  tie-break duplicate custom names by path id.
- Use the oldest ready path (`prepared` or `always_prepared`), falling back to the oldest path,
  for single-level spell summaries, and compare distinct effective levels across ready paths (or
  all paths when none are ready) for multi-path level breakdowns.
- Show `Active` before any path or source mark when a spell carries both.
- Map SRD `always_prepared` class grants to `Domain` (cleric), `Circle` (druid), `Oath` (paladin),
  or `Always prepared`, and single non-class paths to `SheetCasting::ORIGIN_KINDS` labels (`Feat`,
  `Feature`, `Trait`, `Item`).
- Phrase multi-path sources as `by Pact magic`, `by <Class>`, `by the feat/feature/trait`,
  `from the <item noun>` (the prefix before ` of ` when present, else the lowercased item name or
  `item`), or `by a manual path`.
- Omit `each` on single-beam Eldritch blast (`one beam, 1d10 force`). Return `nil` from
  `SheetSpellRoll` when a `+MOD` expression has no casting ability instead of printing literal
  `MOD`.
- Handle `magic-missile` darts alongside `scorching-ray` rays so upcast darts report accurate
  count and per-dart damage.

## Tried for real
Ran `SheetSpells` through the development Rails runner against all seven seeded characters:
Alarra had 22 spells (7 with `Domain`), Brenna had 13 (including `Eldritch blast` with two beams,
`Scorching ray` with four rays at 3rd, `Cure wounds` with two paths and its level breakdown, and
active `Hex`), Vesper had 18 (6 unprepared, 4 rituals with no ritual mark), and Thorn, Kethra,
Mudge and Orik each returned an empty list.

In rolled-back development transactions, also ran all 319 imported SRD spells through `SheetSpells`
on Alarra with zero anomalies (no `"feet"`, `"MOD"`, `"Instantaneous"`, or malformed punctuation),
and checked edge scenarios: switching Alarra to `lawful_evil` changed `Spirit guardians` to
`3d8 necrotic`; adding `Magic missile` and `Burning hands` to Brenna's Warlock class produced
`five darts at 3rd, 1d4+1 force each` and `Action, self, Dex save 15, 5d6 fire`; moving Brenna's
concentration onto the ring `Cure wounds` path gave `[Active, 2 paths]`. After review, repeated rolled-back development runner checks on Alarra for the fixed cases:
`Ice storm` produced `2d8 bludgeoning + 4d6 cold` at 4th and `4d8 bludgeoning + 4d6 cold` at 6th;
`Flame strike` produced `4d6 fire + 4d6 radiant` at 5th and
`4d6 fire + 4d6 radiant + 2d6 fire or radiant` at 7th; `Meteor swarm` produced
`20d6 fire + 20d6 bludgeoning`; homebrew spells using `1d8 + MOD + 2` and `MOD` resolved to
`1d8+6 fire`, `4 fire`, `heals 1d8+9`, and `heals 7` on Alarra's Cleric path, and omitted
damage/healing on a fixed-number path with no casting ability. B7 adds the endpoint, and no
screen changed.

## Questions for you
None.

## Departures from the mockup or the plan
None.

## Least confident about
Multi-path source phrasing for items derives the noun from the text before `" of "` in the origin
source name (so `"Ring of spell storing"` becomes `"from the ring"` and `"Spell scroll"` becomes
`"from the spell scroll"`). Unusual homebrew item names could read awkwardly.

## Must-fix findings
Round 1 findings, by review number:

1. **Split damage types (`ice-storm`, `flame-strike`, `meteor-swarm`).** Added an SRD-only
   `SPLIT_DAMAGE_TYPES` rule in `SheetSpellRoll#damage_summary` so `Ice storm` formats as
   `<N>d8 bludgeoning + 4d6 cold`, `Meteor swarm` as `20d6 fire + 20d6 bludgeoning`, and
   `Flame strike` as `4d6 fire + 4d6 radiant` at 5th plus `+<extra>d6 fire or radiant` when
   upcast so the caster's choice stays visible. Added base, upcast, homebrew-isolation, and
   `SheetSpells` integration tests.
2. **Additive `MOD` anywhere in damage or healing expressions.** Replaced the trailing-only
   `+MOD` check in `SheetSpellRoll#expression` with term-by-term parsing that resolves signed
   `MOD` terms anywhere in the expression (such as `1d8 + MOD + 2`, `MOD`, `MOD + 1d8`, and
   `1d8 + MOD - 1`), folds flat bonuses together, and returns `nil` whenever any `MOD` term
   lacks a casting ability. Added damage and healing tests with and without a casting ability.
3. **Simplification should-fix (applied).** Collapsed the five repeated `Cure wounds` grant
   creations in `SheetSpellsTest` into a small table loop and dropped the explicit `destroy!`
   cleanup handled by the test transaction.

## Checks
`bin/check-step B6b` passed after round-1 fixes: Scope passed (266 production lines added
against ~190 expected), Frontend passed (82 suites, 959 Jest tests, format, lint, typecheck,
cspell, routes), Accessibility skipped (no frontend changes), Backend passed (RuboCop 132 files,
bundler-audit, Brakeman, seeds, 240 Rails tests, 1,507 assertions). Comparison page: none (no UI
changes).
