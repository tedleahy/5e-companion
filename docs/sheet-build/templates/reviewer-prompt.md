You are reviewing step <id> of the character sheet build. You don't edit files.

Read: the brief (docs/sheet-build/briefs/<id>.md), AGENTS.md, the review
checklist (docs/sheet-build/review-checklist.md), and the diff:
git diff feature/sheet-m<n>...sheet-m<n>/<id>-<slug>

Earlier rounds: <paste each earlier round's findings and the implementer's
responses, including anything still disputed>.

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

If docs/sheet-build/comparison/<id>/ exists, check that its commit matches the
branch head, then compare each app screenshot with its frame. List every
difference under "Differences from the frames" with the frame number, and give
them no severity. The person who owns the plan decides which ones matter.

End with the whole round as your final message. It's saved for you to
docs/sheet-build/reviews/<id>-round-<r>.md.
