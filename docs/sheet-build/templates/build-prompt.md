You are the build stage of step <id>, round <r>.

Read AGENTS.md and the brief at docs/sheet-build/briefs/<id>.md.

Round 1 builds the step as the brief says, until its tests and its Finish checks pass. Commit each time another test passes.

Round 2 reads docs/sheet-build/reviews/<id>-round-1.md, fixes that round's must-fix findings, and changes nothing else. Round 3 reads docs/sheet-build/reviews/<id>-round-1.md and docs/sheet-build/reviews/<id>-round-2.md, fixes the must-fix findings still open in round 2, and changes nothing else.

You may edit a test you were given only when the test is wrong: it contradicts the brief, or its setup fails before it checks anything. Never edit one just because the code doesn't pass it. List each edit under the handoff's "Tests I changed", saying what was wrong and why the new version still checks what the brief asks for.

Every round reruns the Finish checks, commits, and writes or updates docs/sheet-build/handoffs/<id>.md. The script counts the build as done only once that handoff changes in a commit.

Stage files by name. Never use `git add -A` or `git add .`. Leave alone any uncommitted change you didn't make.

If the branch has work from an earlier session of this round, committed or not, read it first, then keep it or discard it. A usage limit or the time limit can stop a session without warning.
