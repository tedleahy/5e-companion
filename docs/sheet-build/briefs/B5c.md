# Step B5c: Casting and resources

Milestone branch: feature/sheet-m1     Step branch: sheet-m1/B5c-casting-and-resources
Implementer: Gemini 4 Neon on Antigravity, high effort
Reviewer: GPT-6.3 Astra on Codex, medium effort
Depends on: 1.1, B1 through B4, B5a
Expected size: about 240 lines of code, not counting tests

## Goal
Give later sheet builders and B7 the `spellcasting` and `resources` sections in all four contract
fixtures plus sparse sheets, along with per-path casting resolution for B6a, B6b and B7.

## Must be true when it's done
1. Class casting cards appear in class `position` order for classes with catalog spellcasting at
   their level, class-level casting overrides, or linked spells. Warlock renders as `Pact magic`
   with detail `Warlock <level>`; other casting classes use the class name and `Level <level>`.
   Non-casting classes and unlinked classes without overrides or spells omit a card (Brenna,
   Alarra, Thorn, Vesper, Kethra).
2. Class save DC is `8 + proficiency + modifier` and spell attack bonus is `proficiency + modifier`,
   applying `spellcasting_ability_override` before the catalog ability. Missing scores or zero total
   level leave calculated values nil; save DC and attack bonus overrides replace the effective value
   while keeping calculated and override separate (`DerivedValue` contract).
3. Preparing classes (`cleric`, `druid`, `wizard` at `max(1, level + modifier)` and `paladin` at
   `max(1, level / 2 + modifier)`) report `preparation` with counts of prepared levelled spells,
   always-prepared levelled spells (which never count toward `prepared`), and `limit` (nil when the
   ability modifier is unknown). Known casters and non-class sources report `preparation: nil`
   (Alarra, Vesper, Brenna).
4. Non-class spell paths with an effective `spellcasting_ability` group by origin identity into
   casting cards after class cards (such as Brenna's Magic initiate, kind `feature`, detail `Feat`),
   using their effective ability and linked to matching origin resources. Fixed-number paths without
   a casting ability (such as Brenna's Ring of spell storing) create no card
   (`casting_source_id: nil`). Per-path casting follows `data-model.md`: path override, then
   rule-provided fixed value, then path ability override or class stats; Pact Magic levelled paths
   (excluding `mystic_arcanum` and spells above the Pact Magic slot level) derive `cast_at_level`
   from the Warlock slot level.
5. Resource maximums use `maximum_override` when set, otherwise derive from rules: `hit_dice` from
   class level; `pact_magic` count and `slot_level` from Warlock progression (levels 1–20);
   `spell_slot_1`–`9` from the single casting class's progression or, with two or more non-Warlock
   casting classes, from the 5e multiclass caster-level table (full casters at full level, half
   casters at half level rounded down, Pact Magic excluded); and SRD class resources
   (`channel_divinity`, `action_surge`, `second_wind`, `dark_ones_own_luck`, `arcane_recovery`,
   `lay_on_hands`, `indomitable`, `ki`, `rage`, `sorcery_points`, `wild_shape`,
   `bardic_inspiration`, `mystic_arcanum_6`–`9`). Unknown maximums and level-20 unlimited Rage (SRD
   sentinel `9999`) return a nil maximum. Each resource also has `unlimited`, which is true only for
   that Rage when the player hasn't set their own maximum.
6. Resources appear in the plan's resource order: spell slots (by `slot_level`) or Pact magic, then
   class and subclass feature resources in feature order, then hit dice in class order, then
   remaining resources in creation order. Hit dice always emit `reset_on: "long_rest"`, even for
   legacy rows stored with `short_rest`. Casting card `resource_ids` list each card's resources in
   that order, and non-class levelled spell paths link `uses_resource_id` to their matching origin
   resource (Brenna, Alarra, Thorn, Vesper).
7. Resource `kind`, `slot_level` and `summary` match all four fixtures and Kethra: nil for spell
   slots and plain manual resources; hit-die size and half-recovery line for hit dice; static
   catalog resource lines from `backend/config/srd/summaries.yml` matched by full catalog identity
   `(source_key, content_type, external_key)` and followed by the row's own reset timing (Ring of
   spell storing's `"Stored levels"` becomes `"Stored levels, refilled by hand"`); rule-derived lines for Pact magic, Channel divinity, Second
   wind, Action surge, Dark One's own luck, Arcane recovery, and spell-granting feat resources
   (`Cure wounds once, long rest`); and manual feature descriptions such as Portent.

## Choices the plan left open
Cap class and multiclass progression lookups at level 20 when total or class level exceeds 20, since
the SRD tables end at 20 and levels above 20 produce a warning rather than an error.
Match class feature resources to `CharacterFeatures` for ordering and manual description fallback by
catalog feature key or case-insensitive saved name. Class and subclass features win over manual ones
with the same name, then position and id decide. Resources that still tie sort by id.
Group non-class ability-casting paths and match their origin resources by
`(kind, content_type, source_key, external_key)`, mapping `feat` to `feature`/`Feat`, `feature` to
`feature`/`Feature`, `race`/`subrace` to `race`/`Trait`, `item` to `item`/`Item` and `manual` to
`manual`/`Manual`.
When hit dice have no stored `hit_die` and no `catalog_class` (such as Mudge), emit `"Half recovered
on a long rest"` rather than nil so the UI does not fall back to plain `"Long rest"`.
Spell out counts 1 to 10 as words (`one`–`ten`) in resource summaries and use digits above 10.

## Needs the plan owner
Decided on 20 December 2026, after the review:

- An unknown maximum is null. An unlimited one is null too, with `unlimited: true` to tell them apart.
- The sheet shows an unknown maximum as "2/?" between minus and plus, and an unlimited resource as "∞"
  with no buttons. F5 makes that change, with the contract type and fixtures.

## Allowed paths
```allowed
backend/app/services/sheet_casting.rb
backend/app/services/sheet_casting/**
backend/app/services/sheet_resources.rb
backend/app/services/sheet_resources/**
backend/config/srd/summaries.yml
backend/test/services/sheet_casting_test.rb
backend/test/services/sheet_resources_test.rb
docs/sheet-build/**
```

## Not in this step
Armour class, initiative and speed (B5b), attacks and actions (B6a), spell summaries and spell
grouping (B6b), feature groups, item lines and warnings (B6c), and the endpoint, serializer and
golden request test (B7). No UI or seed changes.
