Check the fixes for step <id>. Change no files except your review.

Your findings are in docs/sheet-build/reviews/<id>-round-1.md, the builder's answers are in docs/sheet-build/handoffs/<id>.md, and these are the changes since your review:
git diff <round-start>...<step-branch>

Check only two things: whether each must-fix finding is fixed, and whether the fixes broke anything. Rerun what failed before, rather than reading the code alone. If the fixes simplified tests, check that no test case or assertion was dropped or weakened. Don't review the rest of the step again. If the builder disputes a finding and you agree, close it. Close a finding once the problem itself is fixed. Keep it open over a missing or weak test only when the test is for app behavior.

If docs/sheet-build/comparison/<id>/ exists, list the differences from the frames again, because the plan owner reads the latest list.

Start the review with a `## Questions for you` section, written as "Questions for the plan owner" in docs/sheet-build/chain.md describes. It replaces the round-1 list in the pull request description, so copy every question still unanswered from your first review and the handoff in full, add any new ones, or write `None.` `bin/step-next` refuses a review without this section.

Follow it with a `## Review summary` section covering both rounds. `bin/step-next` copies it verbatim into the pull request description too, so keep it concise and use file paths in backticks instead of relative `../` links. Summarize the round-1 and round-2 outcome in a sentence or two, then list every still-open `must-fix` and `should-fix` finding from either round (omitting round-1 `should-fix` items that the fixes resolved)—each with its round number and a brief summary rather than a bare number—or `None`.

Write the result to docs/sheet-build/reviews/<id>-round-2.md and don't commit it. The script does that. Use the same labels as before, and make its last line `Open must-fix findings: <n>`, counting the ones from your first review that are still open. The step goes to the plan owner next, whatever the count.

Then follow "Moving to the next stage" in docs/sheet-build/chain.md.
