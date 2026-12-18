# Handoff: step B5a

## What changed
SheetAbilities derives the six scores and modifiers, proficiency bonus, saves, 18 skills,
skills note and three passives. It preserves calculated bonuses alongside overrides. B5b can
call half_bonus("dex") for initiative. The SRD importer now treats the five Other entries as tools.

## Choices the plan left open
Match manually saved standard skills by name ignoring case. Round a manual half down when
no feature specifies rounding. When both features apply, use the larger half once and show
both notes. This keeps manual rows usable and avoids stacking proficiency.

## Tried for real
Ran Rails db:seed and used Rails runner against the development database. The six fields
matched the corresponding JSON in all four contracts. In Perception, Investigation, Insight
order, Brenna had 14/11/14, Alarra 14/10/17, Thorn 14/10/14 and Vesper 11/19/11.
Vesper's thieves' tools had category tool and rank expertise. Kethra had +2 proficiency
with unknown saves, skill bonuses and passives. No UI changed.

## Departures from the mockup or the plan
None.

## Least confident about
Manual half ranks lack a rounding direction. The default matters for odd proficiency bonuses.
The service assumes the standard SRD skills have been imported and uses a fresh instance per read.

## Must-fix findings
Awaiting review.

## Checks
bin/check-step B5a passed scope, frontend (834 tests) and backend (172 tests, 1,090 assertions).
140 lines added against 145 expected. Accessibility skipped because no frontend files changed.
Used BUNDLE_FROZEN=true to keep the installed Bundler from rewriting the lockfile.
