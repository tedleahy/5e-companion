# Step B5a: Abilities and proficiency

Milestone branch: feature/sheet-m1     Step branch: sheet-m1/B5a-abilities-and-proficiency
Implementer: GPT-6.3 Astra, medium
Reviewer: Opus 5.5
Depends on: 1.1, B1 through B4
Expected size: about 145 lines of code, not counting tests

## Goal
Give later sheet calculations and B7 the ability and proficiency values in the four contract
fixtures, including the sparse sheet behavior. Correct the catalog category for Vesper's tools.

## Must be true when it's done
1. For the six abilities in fixture order, subtract 10 and halve, rounding down. Missing scores
   leave modifiers and dependent calculations nil (Kethra).
2. Proficiency starts at +2 and rises by one at total levels 5, 9, 13 and 17 across classes
   (Vesper). With no levels it is unknown.
3. All six saves use the matching modifier plus proficiency when trained. Preserve the calculated
   and overridden bonuses separately (Thorn and the contract's DerivedValue).
4. All 18 SRD skills appear in fixture order. Apply zero, one or twice proficiency for untrained,
   proficient and expert checks. Use current catalog category and ability, falling back to saved
   values for manual rows. Rank overrides precede calculation and bonus overrides replace the
   result, even when calculation is impossible (Vesper and data-model.md).
5. Remarkable athlete grants half rounded up on untrained STR, DEX and CON checks, Jack of all
   trades half rounded down on untrained checks. Neither affects saves. Explain active rules in
   skills_note, otherwise nil (Thorn, decisions and gap 5).
6. Passive Perception, Investigation and Insight are ten plus the effective skill bonus or nil
   when unknown (all four fixtures).
7. Import all five SRD Other entries as tools and document that mapping (gap 11).
8. The plan owner confirmed after round 1 that matching skill rows use the strongest effective
   rank (expertise, proficient, half), applying each row's rank_override before comparing.
   Skills and saves keep a bonus_override from either row, regardless of load order.

## Choices the plan left open
Match manually saved standard skills by name ignoring case. Use ordinary rounding down for a
manual half without a feature. When both features apply, take the higher half once and explain
both. These choices keep manual rows usable and avoid stacking proficiency.
Prefer catalog rows for the ability, tied ranks and conflicting bonus overrides. Break remaining
ties by lowest saved row id so results are stable. The winning rank determines rank_overridden.

## Needs the plan owner
None

## Allowed paths
```allowed
backend/app/services/sheet_abilities.rb
backend/app/services/sheet_abilities/**
backend/test/services/sheet_abilities_test.rb
backend/app/services/srd_importer.rb
backend/test/services/srd_importer_test.rb
docs/data-model.md
docs/sheet-build/**
```

## Not in this step
Initiative and other B5b/B5c calculations, arbitrary custom skill lists, advancement, the
endpoint, serialization of equipment proficiencies and the B7 golden request test.
