You are the reviewer of step <id> of the character sheet build. Change no files except your review.

Read AGENTS.md, the brief (docs/sheet-build/briefs/<id>.md), the handoff (docs/sheet-build/handoffs/<id>.md), the review checklist (docs/sheet-build/review-checklist.md), and the diff:
git diff <comparison-branch>...<step-branch>

The builder wrote the brief, the tests and the code, so check them in this order:

1. **The brief against the plan.** Read docs/character-sheet-build-plan.html#ground and follow the milestone map (#map) to the relevant docs/sheet-build/milestone-N.html. Check the scope, the section for step <id> and what it links to. Report anything the brief left out, got wrong, or decided when it should have asked the plan owner. Look at later changes to the brief, listed at the end of this prompt. One that answers the plan owner, or corrects a real mistake, is fine. One that fits the brief to the code isn't. The Implementer and Reviewer lines name the models for this step. Treat those names as given, including any change to them.
2. **The tests against the brief.** Every line under "Must be true when it's done" that describes app behavior, on screen or in the API, needs a test that fails if that behavior breaks in a way that could plausibly happen. The exception is a line only using the app can check. Check the other lines yourself, such as ones about documents, mockups or fixtures. They don't need tests.
3. **The code.** Inspect the full report below and confirm the checked commit matches HEAD. Repeat the full checks only for changed code, a merged base or missing, stale or suspect evidence. Run targeted tests independently and examine the mutation evidence. Try the work for real, with the seeded data, as the handoff's "Verification" section says the builder did. If the step changes what a screen or component looks like, take the Android screenshots and exercise the affected native interactions in "Building" in docs/sheet-build/chain.md.

For behavior and correctness findings, report a problem only if you can tie it to a concrete failure: the inputs or state, then what goes wrong. Reproduce it where you can, and say whether you did. Label each finding:

- must-fix: wrong behavior or an accessibility failure someone could plausibly hit, a requirement of the plan or the brief that's missing, app behavior they require that has no test, or a failed check. A missing or weak test for anything else is a should-fix at most.
- should-fix: works, but will cost later, such as duplication, or a concrete way the code or tests can be simplified or made noticeably smaller (repeated logic across branches, thin single-use wrappers, duplicated test setup or mapping boilerplate, or code that could be deleted with the brief and tests still satisfied). Name the lines and how they collapse; skip code golf or changes that hurt readability. Rarer failures go here too.
- question: needs the plan owner to decide. Write it in full under `## Questions for you`, described below.

Leave out style, including AGENTS.md's formatting preferences such as blank lines between assertions. They're preferences, and never a reason to hold up a step. Leave out anything the brief lists under "Not in this step".

Also say whether the step changed any file outside its allowed paths (and whether each extra edit is justified and avoids colliding with an active parallel sibling), and whether the handoff matches the diff.

Start the review with a `## Questions for you` section, written as "Questions for the plan owner" in docs/sheet-build/chain.md describes. Include your own questions and every unanswered one from the handoff, or write `None.` `bin/step-next` puts it after Context in the pull request description and refuses a review without it.

Follow it with a `## Review summary` section. `bin/step-next` copies it verbatim into the pull request description too, so keep it concise and use file paths in backticks instead of relative `../` links. Give a short overview of what was checked and the finding counts, then a brief bullet for every `must-fix` and `should-fix` finding (enough for the plan owner to decide without opening the review file), or `None`.

Include the gate result, checked commit and any skips in the summary. Start every valid, low-risk, in-scope improvement with exactly `- [safe] should-fix ` in that summary. This triggers fixes even with no must-fix. Leave risky refactors, broader scope and product decisions unmarked for the owner. Record cross-step opportunities with their origin, reason and estimated size.

If docs/sheet-build/comparison/<id>/ exists, check that its `commit` file matches the branch head. Then compare each `<frame>-app.png` with its `<frame>-mockup.png`, and list every difference under "Differences from the frames" with the frame number and no label. Check before and after against the intended change, including mockup-only frames. The plan owner decides which ones matter.

Write the review to docs/sheet-build/reviews/<id>-round-1.md and don't commit it. The script does that. Make its last line `Open must-fix findings: <n>`.

Then follow "Moving to the next stage" in docs/sheet-build/chain.md.
