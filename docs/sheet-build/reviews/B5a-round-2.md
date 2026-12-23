# B5a review, round 2

Checked the changes from `2b314ca` to `45bc975541e9fb2e7de93290d72bff3ec7855cb0`. Round 1 had no must-fix findings. The plan owner asked for both should-fix findings to be fixed.

## Round 1 findings

1. **Behavior fixed, one test gap left (should-fix). A manual row hid the catalog row for the same skill or save.** I reran the round 1 cases on seeded characters, with the rows loaded in both orders:
   - Thorn's Perception with a manual `half` row stays `proficient` at +4, with a passive score of 14. A manual `expertise` row raises it to +7.
   - Alarra's Medicine with a manual `proficient` row keeps +9 over a calculated +7.
   - Thorn's Strength save with an override of 12 keeps it beside a manual row.

   **What's left:** no test fails if a skill's `bonus_override` is read only from the row with the winning rank. I made that change in a scratch copy and the step's tests still passed. In the test's skill cases, the override always sits on the row whose rank also wins. With that change, a +9 override on a `proficient` Medicine row would disappear once a manual `expertise` row was added. The code handles this correctly today, and the same rule is tested for saves. It stays should-fix because nothing can write these rows in milestone 1, but the contract fixtures have no duplicate rows, so B7's golden test won't catch it either.

   To close it, give the manual Perception row in the test an override of 6, then expect an override of 6 and a passive score of 16. I tried that in the scratch copy. It passes on the real code and fails on the changed code. [Duplicate skills test](../../../backend/test/services/sheet_abilities_test.rb#L72)

2. **Fixed. Gaps in the tests.** The standard skills test now includes a homebrew skill and checks "Sleight of hand". Reading skills from every source, or changing names to title case, now fails it. The plan owner didn't ask for the other two gaps, retired skills and same-key features from other sources, so they stay as they were.

## Whether the fixes broke anything

Nothing broke. The B5a fields still equal the contracts for Brenna, Alarra, Thorn and Vesper. I made 12 deliberate breakages to the fixed code, and the tests caught 11. The other is the gap in finding 1.

`bin/check-step B5a` passed scope, frontend and backend, with 174 Rails tests and 1,099 assertions. Accessibility was skipped because no frontend files changed. The check counted 147 lines against the estimate of about 145.

The change to the brief records the plan owner's answer, and data-model.md states the same rule. The handoff matches the diff.

## Choices the builder made

The agreed rule left these open. The brief and data-model.md record them, and I have no objection:

- The catalog row decides the ability, wins when ranks tie, and wins when both rows have an override.
- Between manual rows, the lowest id decides.
- `rank_overridden` describes only the row whose rank is shown.

## Differences from the frames

`docs/sheet-build/comparison/B5a/` doesn't exist and the step changes no frames, so there is nothing to compare.

Open must-fix findings: 0
