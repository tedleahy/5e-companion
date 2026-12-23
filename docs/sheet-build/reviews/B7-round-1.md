# Review: step B7, round 1

## Questions for you

None.

## Review summary

I checked the brief against the plan's B7 entry and the sections it draws on: Endpoint, the contract's
principles and top-level fields, The golden test, and the 1.1 decision to drop the mockup checks with
`contract.test.mjs`. Then I checked the tests against each "Must be true" line and ran `bin/check-step B7`,
which passed with 263 Rails tests. I also ran Rails against the seeded development database and repeated
the handoff's live checks. All four full sheets match their fixtures after normalization, and Mudge, Kethra,
Orik and the bad ids behave as the handoff says.

Findings: 0 must-fix, 0 should-fix, 0 questions.

Scope: every changed file is inside the allowed paths, and no active sibling touches them. The handoff
matches the diff. The step is 125 lines against the brief's estimate of 165.

## The brief against the plan

The brief covers everything in the plan's B7 entry: the show action, the 404, the serializer, the golden
test against all four fixtures, Kethra's request test (scores, null for what can't be worked out, no
warnings), and deleting `contracts/character-sheet/contract.test.mjs`.

- Criteria 1 and 2 restate the plan's Endpoint section: the list's authentication, and the same
  `{"error":{"code":"not_found"}}` for a missing character and someone else's.
- Criterion 3 matches The golden test: per-list id placeholders, references, any non-negative
  `lock_version`, and exact order for everything else.
- Criterion 4 makes "null for what can't be worked out" concrete. Kethra has classes and scores, so her
  walking speed is the only value that can't be worked out, and the brief names it.
- Criterion 5, Mudge's condition marks, goes beyond the plan's entry. It comes from the contract
  (`ActiveCondition.instances`, "one entry per condition however many sources applied it") and the data
  model (exhaustion's level lives in `CharacterEffects.state`, not in separate condition rows). Testing it
  is reasonable, because none of the four fixtures has a condition.
- Both choices under "Choices the plan left open" are sound defaults that a later step can change. Row id
  order for languages and other proficiencies matches how the seeds insert them. Grouping manual effects by
  name holds only until the conditions catalog exists. Neither needed the plan owner.
- Deleting the mockup frame checks follows the 1.1 approval ("the mockup's frame checks go when B7
  deletes contract.test.mjs"), which settled finding 6 of 1.1's first review.
- The brief hasn't changed since it was first committed. The Implementer and Reviewer lines are taken as
  given.

## The tests against the brief

`backend/test/controllers/api/v1/character_sheet_test.rb` loads the real seeds and makes real requests.

1. **401 without a token.** `requires bearer authentication` asserts 401 and the `WWW-Authenticate` header.
   If `show` skipped the list's authentication, `Current.user` would be nil and the request would not
   return 401.
2. **The same 404 for missing and unowned characters.** The test checks status and exact body for id 0,
   Orik's id and `<id>oops`. Dropping the `Current.user` scope would give 200 for Orik, and dropping the
   exact-id check would give 200 for `oops`.
3. **The golden test.** Each of the four fixtures is fetched by name and compared after `normalize_sheet`
   on both sides. The normalizer keeps array order and numbers references by first appearance, so a
   reordered list or a reference to the wrong row fails. The extra `id` assertion makes sure the response
   is the requested character.
4. **Kethra.** Scores in order, the all-null speed, AC 18 over a calculated 11, Lay on hands 15/15 as the
   only resource, the exact draft summary, and empty `spells`, `spellcasting`, `items` and `warnings`.
5. **Mudge.** The test adds a second, lower-case `poisoned` and an Exhaustion level 2. It expects one
   `poisoned` entry with 2 instances, keyed by the older effect, and exhaustion only as `exhaustion_level`.
   Breaking the grouping, using the newer key, or letting the stateful exhaustion row through as a
   condition would each fail it.

Every criterion that describes API behavior has a test that would catch a plausible regression.

## The code

`bin/check-step B7` passed: scope, frontend (Jest), backend (RuboCop, audits, Brakeman, seeds, 263 Rails
tests with 1,656 assertions). Accessibility was skipped because nothing under `frontend/` changed.

I ran Rails on a spare port against the seeded development database with the demo token:

- `/1` to `/4` returned Thorn, Alarra, Vesper and Brenna. I saved each body and compared it with its fixture
  using `SheetNormalizer`. All four matched.
- `/5` (Mudge): `conditions` `[{"key":"poisoned","name":"Poisoned","instances":1}]`, `exhaustion_level` 0,
  no concentration.
- `/6` (Kethra): scores 16, 12, 14, 8, 10, 14; speed all null; AC 18 over 11 with override 18; one resource,
  Lay on hands 15/15; draft 3 of 5 toward level 4; no warnings, spells or items; proficiency bonus 2.
- `/7` (Orik), `/0`, `/1oops`, `/abc`, `/-1`, `/01`, `/1%20` and an id past the bigint range all returned 404
  with exactly `{"error":{"code":"not_found"}}`. `/1.json` returned Thorn, because Rails reads `.json` as
  the format.
- No token and a wrong token both returned 401.
- Brenna's request ran 26 queries with no repeated per-row loads, so the preloads in `show` cover what the
  sheet services read.

I found nothing the tests miss that a player could hit with milestone 1 data. Some notes for later steps,
none of them findings:

- `CharacterSheet#conditions` counts only effects with `source_kind` `manual`, no state and no
  concentration. A condition applied by another source (`external`, `character_spell`, `character`)
  would be left out, and a stateless manual effect that isn't a condition would show as one. Milestone 1
  has no effect writes and no such seeds, so no sheet shows either case today. The code comment and the
  handoff both mark this as temporary until the conditions catalog fills `condition_id`.
- `level_up_draft` uses `slice`, so a draft whose state lacks a key would drop that key from the response.
  The list's `draft_summary` uses `fetch` and would raise instead. Only Kethra's seeded draft exists in
  milestone 1, and it has every key.
- The handoff notes that B5a returns a null proficiency bonus for a character with no class levels, while
  `frontend/src/api/character-sheet.ts` types it as a number. No milestone 1 character can lack levels,
  so this belongs to whichever step first lets one exist.

## Scope and handoff

Changed files: `backend/config/routes.rb`, `backend/app/controllers/api/v1/characters_controller.rb`,
`backend/app/services/character_sheet.rb`, `backend/test/controllers/api/v1/character_sheet_test.rb`,
the deleted `contracts/character-sheet/contract.test.mjs`, and the brief and handoff. All are in the
allowed paths. Nothing outside `contract.test.mjs` itself refers to the deleted script except old step
documents.

The handoff matches the diff: the exact-id check, the condition grouping and exhaustion rule, the deleted
script, and the check results. There are no Android screenshots or comparison pages because the step
doesn't change anything on screen, and `docs/sheet-build/comparison/B7/` doesn't exist.

Open must-fix findings: 0
