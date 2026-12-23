Fix step <id> using docs/sheet-build/reviews/<id>-round-<previous>.md and docs/sheet-build/briefs/<id>.md.

Address every valid must-fix and every valid `- [safe] should-fix`, even when there are no must-fix findings. Add a failing test for each reproducible bug where possible. Explain disputed items, risky changes, scope expansion and product choices in the handoff for the reviewer and plan owner. Leave those changes pending.

Run targeted tests and `bin/check-step --quick <id>`. Repeat affected mutation and real interaction checks. Update docs/sheet-build/handoffs/<id>.md with the result for each finding and commit it. This starts the full checks for review round <r> when you follow "Moving to the next stage" in docs/sheet-build/chain.md.
