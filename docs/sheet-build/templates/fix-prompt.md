Fix the review of step <id>. The review is docs/sheet-build/reviews/<id>-round-1.md, and the brief is docs/sheet-build/briefs/<id>.md.

Fix every must-fix finding, any should-fix finding that only deletes code, and any round-1 simplification should-fix finding that clearly preserves behavior, readability and test coverage. Change nothing else. The plan owner decides on the rest. Add a test for each bug that a test could have caught. If you think a must-fix finding is wrong, or a simplification should-fix looks risky or drops a needed guard, leave the code alone and explain why in the handoff.

Then rerun `bin/check-step <id>`. If a fix changed how the step behaves, try that part for real again. Update docs/sheet-build/handoffs/<id>.md, including what you did about each must-fix finding and any simplification should-fix you applied or skipped, and commit it. The script counts the fixes as done once that file changes in a commit.

Then follow "Moving to the next stage" in docs/sheet-build/chain.md.
