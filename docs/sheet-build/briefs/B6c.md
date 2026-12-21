# Step B6c: Feature and item lines

Milestone branch: feature/sheet-m1     Step branch: sheet-m1/B6c-feature-and-item-lines
Implementer: Gemini 4 Neon on Antigravity, high effort
Reviewer: Opus 5.5
Depends on: 1.1, B1 through B5d, B6a
Expected size: about 260 lines of code, not counting tests

## Goal
Build read-only Character feature groups and Gear item rows for B7 from character, resource and
catalog records, matching the four contract fixtures and the build plan's Rules section. No warning
checks, since milestone 1 sends no warnings.

## Must be true when it's done
1. `SheetFeatures#feature_groups` groups a character's features in display order: each class in
   stored class order paired immediately with its subclass, then race with its subrace combined into
   one `race` group labeled with the subrace or race name, then background (`<Name> background`),
   then one `feat` group per feat (`Feat, taken at level <n>` or `Feat`), then any remaining or
   manual rows under `other` (`Other`). Empty groups are omitted, so sparse sheets with no features
   return an empty list (Rules, all four fixtures and Kethra).
2. Within each group, features follow saved `position` then `id`. A feature or trait whose catalog
   parent is present in the same group nests in that parent's `children` array as `{ id, name }`;
   when the parent is absent on the sheet, the row stays top-level (Brenna's Eldritch invocations
   vs Pact of the blade, Thorn's Fighting style: Dueling).
3. Feature summaries come from character-dependent rule handlers where rules scale with the
   character, otherwise from the catalog `summary` column, otherwise from `description` on non-catalog
   or unsummarized rows, else `nil`. Dynamic handlers cover Pact magic slots, Dark One's blessing,
   Channel divinity uses, Destroy undead CR, Preserve life pool, Second wind healing, Action surge
   uses, Extra attack tiers, Arcane recovery budget, Sneak attack dice and Expertise skills and
   tools, with rule table coverage (Rules, all four fixtures).
4. `SheetItems#items` returns every carried item in player order (`position`, `id`) with string
   ids, `equipped_slot` cleared when not equipped, `container_id` as a string or `nil`, and
   `is_container` true whenever the item holds other items or is a flagged SRD container.
5. Item summaries follow the Rules formula: containers report `"1 thing inside"`, `"N things inside"`
   or `"Empty"`; shields report `"+N AC"`; armor reports category, AC with Dex bonus and max, and
   any Strength minimum; weapons report damage and lowercased properties with thrown, ammunition and
   versatile values (and capitalizing the first property when a weapon deals no damage); Ring of
   spell storing reports rarity and its linked resource's stored levels; everything else uses
   catalog `summary`, then `notes`, then the grant origin such as `"From the Acolyte background"`,
   else `nil` (Rules, all four fixtures and Kethra).
6. All four seeded characters' `feature_groups` and `items` match their golden fixtures exactly
   after normalizing ids, with unique string ids and valid container references (Brenna, Alarra,
   Thorn and Vesper fixtures).

## Choices the plan left open
- Derive class-scaled feature summaries from the owning class's level and SRD level table, falling
  back to the feature key when no matching class row exists, so leveling up updates the summary.
- List Expertise targets with effective-expertise skills first (in skill order, keeping capitalized
  skill names) then tools (lowercasing the leading capital, as in `thieves' tools`), joined with
  commas and `and` without a serial comma; return `nil` when no skill or tool has expertise.
- Flag standard SRD container equipment in `backend/config/srd/summaries.yml` (`equipment` section)
  with `is_container: true` so empty backpacks and bags remain containers (`"Empty"`), while any
  item holding contained items is also treated as a container.
- For Ring of spell storing, read stored levels from the linked resource matching its item origin;
  if the resource has no maximum, omit `"of N"`, and if no resource exists, show only the rarity.
- Format non-background item origins as `"From <name>"` for classes, subclasses and ancestries,
  and `"From the <name> feat"` for feats; ignore manual origins.

## Needs the plan owner
None.

## Allowed paths
```allowed
backend/app/services/sheet_features.rb
backend/app/services/sheet_features/**
backend/app/services/sheet_items.rb
backend/app/services/sheet_items/**
backend/config/srd/summaries.yml
backend/test/services/sheet_features_test.rb
backend/test/services/sheet_items_test.rb
backend/app/services/sheet_text.rb
backend/app/services/sheet_resources.rb
backend/app/services/sheet_actions.rb
backend/app/services/sheet_actions/**
backend/app/services/sheet_attacks.rb
backend/app/services/sheet_spell_roll.rb
backend/test/services/sheet_actions_test.rb
docs/sheet-build/**
```

On 21 December the plan owner asked for review round 1's two should-fix findings to be fixed, along with
the duplication between this step, B6b and the existing services: number words, summary manifest
lookups, class level tables and class-scaled feature lines. The paths after
`sheet_items_test.rb` cover that work.

## Not in this step
Spell tab summaries and `spell` entries in `summaries.yml` (B6b), warning checks (none in
milestone 1), endpoint, serializer and golden request tests (B7), frontend UI and editing.
