# Step B1 review, round 2

Checked `8de744c` against the round 1 findings. All four must-fix findings are fixed. Since round 1, only
`character_tables_test.rb` and the handoff have changed, so the app and the database behave as before.

I repeated the round 1 method in a fresh scratch copy: break one rule, then run the full Rails suite. The
unmodified copy passed all 109 tests.

## Must-fix findings

- **2. Grant contributions: fixed.** The suite now fails if any of the four contribution rules is loosened.
- **3. Effect source and concentration: fixed.** It fails if deleting an item or feature clears the source
  character, if an anchor can have any source kind, or if an anchor can name another character as its
  source.
- **4. Deleting a character through Rails: fixed.** It fails if `character_items` changes to
  `dependent: :destroy`.
- **5. Other rules in the brief: fixed.** It fails for every change listed in round 1. It also fails when
  only the maximum Wild Shape hit points can be negative.

## Did the fixes break anything?

No. `bin/check-step B1` passed scope, frontend and backend, with 597 Jest tests, 109 Rails tests and 507
assertions. Accessibility was skipped because there are no frontend changes. The handoff now also says the
builder installed the PostgreSQL client and linked it into `~/.local/bin`.

## Still open for the plan owner

Finding 10 is withdrawn. The builder is right that the symbol-key handling is needed: without it, editing a
profile in place with a symbol key is rejected. The suite now covers that.

The rest are unchanged, and the numbers are from round 1:

- **1. question.** Is PostgreSQL 18's client an acceptable prerequisite for every checkout? I'd accept it.
- **6. should-fix.** The committed `structure.sql` lacks the last blank line Rails writes. Running
  `bin/setup` on an older database modifies the file, which can fail a later frontend step's scope check.
- **7. should-fix.** Reseeding fails if Brenna is concentrating on something other than Hex.
- **8. should-fix.** Deleting several characters at once can fail if their effects on each other were
  created in the same transaction.
- **9. should-fix.** Four new `character_id` indexes are redundant. The builder left them because removing
  them means editing the migrations.
- **11. should-fix.** The lock that stops simultaneous container moves still has no test. Removing it
  passes the suite.

I'd fix 6 before merging, because it's one blank line and affects the next person to run setup. The others
can wait.

## Differences from the frames

None to compare. B1 has no screens and no comparison folder.

Open must-fix findings: 0
