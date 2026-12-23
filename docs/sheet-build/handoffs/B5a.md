# Handoff: step B5a

## What changed
SheetAbilities derives the six scores and modifiers, proficiency bonus, saves, 18 skills,
skills note and three passives. It preserves calculated bonuses alongside overrides. B5b can
call half_bonus("dex") for initiative. The SRD importer now treats the five Other entries as tools.

After round 1 the plan owner confirmed that matching skill rows use the strongest effective
rank and that skills and saves keep a bonus override from either row. The brief and data model
now record that rule. The standard skills test includes a homebrew skill and checks the spelling
of Sleight of hand.

## Choices the plan left open
Match manually saved standard skills by name ignoring case. Round a manual half down when
no feature specifies rounding. When both features apply, use the larger half once and show
both notes. This keeps manual rows usable and avoids stacking proficiency.

Prefer the catalog row for ability, tied ranks and conflicting bonus overrides. Break remaining
ties by lowest saved row id for a stable result. Only the winning rank sets rank_overridden.

## Tried for real
Ran Rails db:seed and used Rails runner against the development database. The six fields
matched the corresponding JSON in all four contracts. In Perception, Investigation, Insight
order, Brenna had 14/11/14, Alarra 14/10/17, Thorn 14/10/14 and Vesper 11/19/11.
Vesper's thieves' tools had category tool and rank expertise. Kethra had +2 proficiency
with unknown saves, skill bonuses and passives. No UI changed.

Added manual duplicates in memory on the seeded characters and reversed the row order.
Both times Thorn kept proficient Perception (+4, passive 14) and a Strength save override
of 12. Alarra kept her +9 Medicine override. The standard skills test failed as expected
when separately removing the source filter and changing the skill names to title case.

## Departures from the mockup or the plan
None.

## Least confident about
Manual half ranks lack a rounding direction. The default matters for odd proficiency bonuses.
The service assumes the standard SRD skills have been imported and uses a fresh instance per read.

## Must-fix findings
None in round 1. Both should-fix findings addressed for round 2.

Round 2 left one should-fix test gap: no test failed if a skill took its bonus override only from
the row with the winning rank. The plan owner asked the reviewer to close it. The duplicate skills
test now puts an override of 6 on the losing Perception row. No app code changed.

The plan owner then asked for long expected values in that test file to be named variables, with
one entry per line. The expected values are the same.

## Checks
bin/check-step B5a passed scope, frontend (834 tests) and backend (174 tests, 1,099 assertions).
147 lines added against 145 expected. Accessibility skipped because no frontend files changed.
Used BUNDLE_FROZEN=true to keep the installed Bundler from rewriting the lockfile.
