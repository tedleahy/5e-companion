# B5c review, round 1

Reviewed `af141fbcde8c9e209c478de62ecb1836c4612d40` against `origin/feature/sheet-m1`.

## Brief against the plan

The brief has one commit. I took the Implementer and Reviewer lines as given. The 1.1 contract, the four fixtures, the plan's resource and rest rules, and the casting and resource rules in `data-model.md` inform the findings below.

1. **must-fix. The brief leaves out the plan's hit-die reset rule.** The plan gives `long_rest` as the sheet value and explicitly calls out older rows with `short_rest`. I reproduced that state by setting seeded Mudge's hit dice to `short_rest` in a rolled-back transaction. The service returned `reset_on: "short_rest"` beside `Half recovered on a long rest`. Cover the legacy row in the brief, service and test. [Plan](../../character-sheet-build-plan.html#rules), [resource payload](../../../backend/app/services/sheet_resources.rb#L40)
2. **must-fix. The brief leaves out the manifest rule for static resource lines.** The plan puts static lines in the maintained catalog manifest. The brief asks for the Ring of spell storing line but omits where its static text comes from. The implementation checks a bare external key without catalog type or source. I added a different homebrew item's charges with the same external key in a rolled-back transaction. The service gave it `Stored levels, at dawn`. The static line needs to follow the ring's catalog identity, and the brief needs to account for the manifest path if it requires an edit. [Plan](../../character-sheet-build-plan.html#rules), [ring summary](../../../backend/app/services/sheet_resources.rb#L250), [manifest](../../../backend/config/srd/summaries.yml)
3. **question. How should the resource contract represent unknown or unlimited maximums?** The brief calls for null when unknown, while the approved `Resource.maximum` is a number. I unlinked seeded Vesper's Wizard catalog row while leaving the spell slots in place. The service returned current 2 and maximum null for the 1st-level slots. A null handed through to the existing pip control gives zero pips and announces `2 of null left` by inspection. The same contract has no way to express unlimited Rage (finding 8). The owner needs to decide what B7 and the frontend should receive in these cases. [Contract](../../../frontend/src/api/character-sheet.ts#L222), [pip control](../../../frontend/src/components/sheet-blocks/pip-row.tsx#L46)

## Tests against the brief

The service tests exercise the casting math, class and path overrides, missing scores and levels, preparation, non-class grouping, resource links, slot progressions, feature maximums, order and summaries. I verified the fixture and sparse-sheet requirements against seeded data below. The following gaps are from reading the assertions and inputs.

4. **must-fix. Brief item 1 needs a test with two eligible classes and a test for linked-spell eligibility.** The class order test's Wizard/Rogue case has only one eligible card, so returning casting cards in insertion order would pass. Its unlinked Artificer has an ability override and no spell, so removing linked spells as a reason to include a class would also pass. Build two eligible classes out of position order and include an unlinked class whose only casting evidence is a linked spell. [Casting card test](../../../backend/test/services/sheet_casting_test.rb#L8)
5. **must-fix. Brief item 5 needs high-level progression coverage.** The slot table tests only create slots 1 through 5, so dropping tiers 6 through 9 would pass for both single-class and multiclass casters. The existing capped-caster test also cannot tell level 19 from 20 because their first five counts are identical. The Mystic Arcanum cases only check tier 6, so losing tiers 7 through 9 would pass. Exercise at least the high-level unlocks and a count that distinguishes the capped row. [Spell-slot table test](../../../backend/test/services/sheet_resources_test.rb#L71), [feature resource table test](../../../backend/test/services/sheet_resources_test.rb#L109)

## Code and real-app findings

6. **must-fix. A non-class casting card can disagree with every path it represents.** I set all three of seeded Brenna's Magic initiate paths to a Charisma ability override. The paths used Charisma, DC 15 and attack +7, but the card still showed the stored Wisdom, DC 12 and attack +4. The builder chooses the stored ability first for the card, in the reverse order from effective path casting. Cover this case in the grouping test. [Card ability](../../../backend/app/services/sheet_casting.rb#L116)
7. **must-fix. Mystic Arcanum gets the Pact Magic slot level.** I raised seeded Brenna to Warlock 11 and added Mass suggestion as a 6th-level `mystic_arcanum` path with no stored `cast_at_level`, alongside a `mystic_arcanum_6` pool. The path came out at 5th level and the pool had one use. The imported Mystic Arcanum feature grants a cast at the spell's own level without a Pact Magic slot. The brief's Pact Magic fallback needs to distinguish those paths, and the test should exercise one with no stored level. [Path fallback](../../../backend/app/services/sheet_casting.rb#L147), [spell path model](../../data-model.md#characterspells)
8. **must-fix. Level-20 Rage leaks the catalog sentinel as a finite maximum.** I added linked Barbarian 20 and a Rage pool with no override to seeded Thorn. The service reported `maximum: 9999`. At level 20 the SRD grants unlimited uses. The brief promises SRD resource maximums, so this needs handling and a boundary test. Finding 3 covers the contract decision. [Resource progression](../../../backend/app/services/sheet_resources.rb#L177), [SRD 5.1 Barbarian table](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf#page=8)
9. **must-fix. Two different grant sources can share a resource link.** I added an item and a feat grant to seeded Brenna, each with a separate pool and the external key `ward` in the same homebrew source. The item card listed both pools and the item's spell linked to the feat pool, which was created first. The card grouping uses origin kind, but the resource lookup drops it and the catalog content type. Use the same grant identity when finding a card's resources and the path's pool, and cover the collision in a test. [Card and path lookup](../../../backend/app/services/sheet_casting.rb#L116), [resource origin matching](../../../backend/app/services/sheet_resources.rb#L297)
10. **should-fix. A same-name manual feature can lend its description to a different resource.** I added a manual `Portent` at feature position 0 to seeded Vesper with the description `A weather omen`. Her subclass Portent pool acquired that line. The fallback considers every saved feature name, then takes the earliest match. The existing subclass entry should take priority for a class-owned resource when their origins identify which one it belongs to. [Feature matching](../../../backend/app/services/sheet_resources.rb#L276)

### Tried for real

I ran `bin/rails db:prepare db:seed` and called both services with the seeded development rows. The normalized resources and casting cards matched each contract fixture, including the references to resource IDs. Across every spell path I verified `casting_source_id`, `cast_at_level` and `uses_resource_id` against the corresponding fixture. The totals were Brenna 5 resources, 2 cards and 14 paths, Alarra 6 resources, 1 card and 22 paths, Thorn 3 resources and no cards or paths, and Vesper 7 resources, 1 card and 18 paths. Kethra had Lay on hands at 15/15 with no summary. Mudge had hit dice at 1/4 and the half-recovery summary. Both sparse sheets had no casting cards. The reproductions above ran in rolled-back transactions.

## Checks, scope and handoff

- `BUNDLE_FROZEN=true env mise exec -- bin/check-step B5c` passed scope, frontend (849 tests) and backend (186 tests, 1,137 assertions). Accessibility was skipped because the diff has no frontend changes.
- All six changed paths are allowed. The check counted 524 service lines, against about 240 expected. Size did not fail the check.
- The handoff describes the changed services and their size, and its seeded comparisons and check counts reproduced. Its statement that there are no plan departures misses findings 1 and 2.
- This diff changes no rendered screen or component. Android screenshots do not apply.

## Differences from the frames

There is no `docs/sheet-build/comparison/B5c/` directory or B5c entry in `frames.json`.

Open must-fix findings: 8
