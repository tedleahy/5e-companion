# Step B6b: Spell summaries

Milestone branch: feature/sheet-m1     Step branch: sheet-m1/B6b-spell-summaries
Implementer: Gemini 4 Neon on Antigravity, high effort
Reviewer: GPT-6.3 Astra on Codex, medium effort
Depends on: 1.1, B1 through B6a, B5d
Expected size: about 190 lines of code, not counting tests

## Goal
Build the read-only Spells tab list and spell summary lines for B7 from character and catalog
records, matching all four contract fixtures and the build plan's Rules section.

## Must be true when it's done
1. Group character spell grants by catalog spell, keeping custom spells without a catalog link as
   separate entries. Order spells by level (cantrips first, level-less custom spells last), then
   always-prepared spells, then name. Order each spell's paths by id with string ids, casting
   source id, castable `prepared` flag (`prepared` or `always_prepared`), `cast_at_level`, and
   `uses_resource_id` (Rules, all four fixtures).
2. Write spell marks: `Active` (`conc`) when concentrating on any path of the spell; `<n> paths`
   (`ok`) when a spell has multiple paths; otherwise `Domain`, `Circle`, `Oath` or `Always
   prepared` (`ok`) for always-prepared grants, or the non-class origin label (`Feat`, `Feature`,
   `Trait`, `Item`, tone `ok`). Rituals add no mark (Brenna, Alarra, Vesper fixtures).
3. Write single-level spell summaries from casting time (`Action`, `Bonus action`, `Reaction`, or
   the catalog time) and lowercased range with `feet` abbreviated to `ft`, followed by the first
   of: `concentration`, `<Ability> save <DC>` (omitting the DC if unknown), the hit-point phrase
   from `SheetSpellRoll` (healing with casting modifier and Disciple of life, or False life's
   temporary hit points), or non-instantaneous lowercased duration unless the spell deals damage.
   Homebrew catalog spells follow the same formula; custom unlinked spells have a `nil` summary
   (Rules, all four fixtures).
4. Append spell damage at the effective casting level (character level for cantrips, path cast
   level or base level for leveled spells), substituting the path's casting modifier for `MOD`
   and omitting damage or healing whose `MOD` cannot be resolved. Exclude damage carried by other
   attacks or mishaps (`branding-smite`, `divine-favor`, `dimension-door`) via `summaries.yml`,
   and skip entries without a resolved damage type (`sleep`, `prismatic-spray`) (Rules, Gap 3).
5. Apply SRD spell rule handlers only to official SRD spells: Eldritch blast beams by character
   level with Agonizing blast and without Repelling blast's push note; Scorching ray rays and
   Magic missile darts by slot level with `at <ordinal>` when cast above base level; Spirit
   guardians dealing necrotic damage for evil alignments and radiant otherwise (Rules, Brenna and
   Alarra fixtures).
6. For a spell whose active paths cast at more than one distinct level, keep casting time, range,
   and `concentration` if required, then list each active path's level and source as
   `Cast at <ordinal> <source>, ... .` (Brenna's Cure wounds fixture).
7. All four contract fixtures' `spells` arrays match in order, summaries, marks, and normalized
   path references, and sparse or non-casting sheets return an empty list (all four fixtures and
   Kethra).

## Choices the plan left open
- Sort level-less custom spells after leveled spells (the app groups `null` under "Other spells")
  and tie-break duplicate custom names by path id.
- Use the oldest ready path (`prepared` or `always_prepared`), falling back to the oldest path,
  for single-level spell summaries, and compare distinct casting levels across ready paths (or all
  paths when none are ready) for multi-path level breakdowns.
- Show `Active` before any path or source mark when a spell carries both.
- Map SRD `always_prepared` class grants to `Domain` (cleric), `Circle` (druid), `Oath` (paladin),
  or `Always prepared`, and single non-class paths to `SheetCasting`'s origin labels.
- Phrase multi-path sources as `by Pact magic`, `by <Class>`, `by the feat/feature/trait`,
  `from the <item noun>` (prefix before ` of ` when present), or `by a manual path`.
- Omit `each` on single-beam Eldritch blast (`one beam, 1d10 force`). Return `nil` from
  `SheetSpellRoll` when a `+MOD` expression has no casting ability instead of printing `MOD`.
- Handle `magic-missile` darts alongside `scorching-ray` rays so upcast darts report accurate
  count and per-dart damage.

## Needs the plan owner
None.

## Allowed paths
```allowed
backend/app/services/sheet_spells.rb
backend/app/services/sheet_spells/**
backend/app/services/sheet_spell_roll.rb
backend/config/srd/summaries.yml
backend/test/services/sheet_spells_test.rb
backend/test/services/sheet_spell_roll_test.rb
docs/sheet-build/**
```

## Not in this step
Attack table or Play actions (B6a), feature and item lines and warnings (B6c), endpoint,
serializer and golden request tests (B7), non-`spell` sections of `summaries.yml`, UI, contracts,
and editing.
