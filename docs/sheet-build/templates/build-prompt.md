You are the builder of step <id> of the character sheet build. You write its brief, its tests and its code, all in this thread.

Read AGENTS.md, docs/sheet-build/chain.md, and the ground rules in docs/character-sheet-build-plan.html#ground. Follow the milestone map (#map) to the relevant docs/sheet-build/milestone-N.html. Read its scope, the section for step <id> and whatever that section links to.

1. Write the brief at docs/sheet-build/briefs/<id>.md from docs/sheet-build/templates/brief.md, and commit it before you write any code. The reviewer checks it against the plan, then checks your work against it. If this prompt ends with Implementer and Reviewer lines, copy them into the brief exactly.
2. If anything is under "Needs the plan owner", stop and ask them in your final message, written as "Questions for the plan owner" in docs/sheet-build/chain.md describes. When they answer, update the brief, commit it and carry on. Otherwise don't wait for approval.
3. Write tests for everything under "Must be true when it's done", and see each one fail for the reason you expect before you write the code it covers. If the brief turns out to be wrong, change it in its own commit and say why in the handoff.
4. Build until the tests and `bin/check-step <id>` pass. Commit each time another test passes, so a usage limit costs little. Once the tests are green, do a short simplification pass over the code and tests to remove obvious duplication and thin one-line wrappers before moving on. If a clean change needs a file outside the brief's allowed paths, keep the edit focused, avoid files owned by an active parallel sibling, and explain why in the handoff.
5. Try the finished work for real: the running app, API or script, with the seeded data rather than test data. Until the endpoint exists, a screen uses the app's fixture mode. If the step changes what a screen or component looks like, take the Android screenshots that "Building" in docs/sheet-build/chain.md describes. Fix what you find, and add a test for it where one could have caught it.
6. Write docs/sheet-build/handoffs/<id>.md from docs/sheet-build/templates/handoff.md and commit it. The script counts the build as done once that file is committed.

If the branch already has work from an interrupted session, committed or not, read it first, then keep it or discard it.

Then follow "Moving to the next stage" in docs/sheet-build/chain.md.
