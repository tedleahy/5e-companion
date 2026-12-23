Check the fixes for step <id>, round <r>. Change no files except your review.

Read docs/sheet-build/reviews/<id>-round-<previous>.md and docs/sheet-build/handoffs/<id>.md. Inspect the finish report for the checked commit. Rerun the full checks only if stale, missing or suspect. Check the changes since the last review:
git diff <round-start>...<step-branch>

Reproduce the earlier failures and check the fixes for regressions, including native interactions where relevant. Verify that simplifications preserved coverage. Close resolved or disproved findings. Explain disputes and carry forward unresolved items. Keep this review focused on the fixes.

Write docs/sheet-build/reviews/<id>-round-<r>.md without committing. Include these sections in order.

- `## Questions for you` with all unanswered questions from the prior review and handoff written in full per chain.md, or `None.`
- `## Review summary` with the checked commit, results, skips, outcome so far and every open must-fix and should-fix, including regressions, with original round numbers. Mark only actionable low-risk items with the exact prefix `- [safe] should-fix `. Remove the marker on resolution or escalation.
- Differences from the frames, where applicable. Check the capture commit, before and after images and intended changes.

End with `Open must-fix findings: <n>` counting all remaining must-fix items. Round 3 sends any outstanding findings to the plan owner.

Then follow "Moving to the next stage" in docs/sheet-build/chain.md.
