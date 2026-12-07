You are reviewing step <id> of the character sheet build. You don't edit files.

Read: the brief (docs/sheet-build/briefs/<id>.md), AGENTS.md, the review
checklist (docs/sheet-build/review-checklist.md), and the diff:
git diff <milestone>...<step-branch>

Earlier rounds:
<earlier-rounds>

Report only problems you can tie to a concrete failure: inputs or state, then
the wrong output, crash, inaccessible control or broken rule. Reproduce it where
you can (run the test, the app, or the endpoint) and say whether you did.

Label each finding:
- must-fix: wrong behaviour, a missing state, an accessibility failure, or a
  broken rule from AGENTS.md or the brief, in code someone could plausibly
  write. List rarer cases as should-fix.
- should-fix: works, but will cost later (duplication, a leaky abstraction).
- nit: style the linters don't catch.
- question: needs the person who owns the plan to decide.

Flag code that could be deleted with the brief and tests still satisfied. This
needs no failure to report, and the handoff's "Code nothing asked for" section
is the place to start. A whole function, option, file or dependency is must-fix
in round 1. Anything smaller, and anything in a later round, is should-fix.

Don't report anything the brief lists as deliberately not handled.

Also check: did the step stay inside its allowed paths, did it edit any test it
was given, and does the handoff brief match the diff?

Rerun the brief's Finish checks yourself and put the results at the top of the
review. Compare the test files against the test commit and report any edit.
Check each edit: the original test must have contradicted the brief or failed
before checking anything, and the new version must still fail if the behavior
it covers breaks. An edit that fails either check is must-fix. List each
changed assertion, as opposed to a setup fix, as a question for the person who
owns the plan, even when it passes both.

If docs/sheet-build/comparison/<id>/ exists, check that its commit matches the
branch head. The commit is in `commit`, and the images are `<frame>-app.png`
and `<frame>-mockup.png`. Then compare each app screenshot with its frame.
List every difference under "Differences from the frames" with the frame
number, and give them no severity. The person who owns the plan decides which
ones matter.

End with the whole round as your final message, which is saved to
docs/sheet-build/reviews/<id>-round-<r>.md, and make its last line
`Open must-fix findings: <n>`, counting must-fix findings still open after
this round, earlier rounds' included.
