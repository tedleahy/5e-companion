# The chain

Each step of the character sheet build has two T3 threads in the step's own worktree: a builder and a
reviewer. The plan owner approves the step on its pull request.

```mermaid
flowchart TD
    build["build<br/>brief, tests, code, tried for real"] --> question{"Decision only<br/>you can make?"}
    question -- "yes, you answer" --> build
    question -- "no" --> gate1{"Check passes?"}
    gate1 -- "no" --> build
    gate1 -- "yes" --> review["review"]
    review --> mustFix{"Must-fix or marked safe<br/>and below round 3?"}
    mustFix -- "no" --> owner{"You approve the<br/>pull request?"}
    mustFix -- "yes" --> fixes["fixes<br/>the builder's thread"]
    fixes --> gate2{"Check passes?"}
    gate2 -- "no" --> fixes
    gate2 -- "yes" --> fixCheck["fix check<br/>the reviewer's thread"]
    fixCheck --> mustFix
    owner -- "approved" --> close["Close the step:<br/>log, merge"]
    close --> coordinator["Coordinator checks prerequisites"]
```

- **Who does what:** Opus 5.5 builds the frontend steps and any step outside the two streams, and GPT-6.2
  Sol reviews them. GPT-6.2 Sol builds the backend steps, whose ids start with B, and Opus 5.5 reviews
  them. To use someone else, pass `--implementer` or `--reviewer` when the step starts. Leave a flag off
  to keep that role's default. `--implementer` with the usual reviewer's name swaps the two. A model never
  reviews its own work. The brief records the names, and later stages follow the brief.
- **Changing models partway through:** once the brief exists, the flags are refused. When the plan owner
  asks for a different model, edit the brief's `Implementer:` or `Reviewer:` line, commit it, and run
  `bin/step-next <id>` again.
- **Parallel steps.** Independent steps can run in separate worktrees and pull requests once their
  plan prerequisites have merged. Start with two active frontend builds on this PC. Queue full
  frontend checks when Android capture or parallel Rails CI is running, and close one PR at a time.
  For milestone 2, follow the [two-machine schedule](milestone-2.html#coordination) from the first
  launch. The ThinkPad coordinates starts, screenshot publication and closes on both machines.
- **Up to three reviews.** Round 1 covers the whole step. Rounds 2 and 3 check fixes and regressions
  only when needed. In `## Review summary`, start each safe, local, low-risk improvement with
  `- [safe] should-fix ` followed by the source round and a short description. The script returns these
  to the builder even if there are zero must-fix findings. Leave disputed or risky changes, new scope
  and product decisions for the owner. Carry forward open findings and questions in full. After round 3
  the owner decides what remains. A failed gate repeats the current round.

## Every stage

- Read AGENTS.md first. Commit to the step branch without asking.
- Run tools through `env mise exec --`. If `frontend/node_modules` is missing in a frontend step
  that uses fixtures, run `env mise exec -- bin/setup --frontend-only`. For steps that need the API,
  run `env mise exec -- bin/setup`. Each worktree has its own dependencies and Metro cache.
- Stage files by name, never with `git add -A` or `git add .`.
- Leave alone any uncommitted change you didn't make. Don't stage it.
- If you're stuck, don't move to the next stage. Say what happened in your final message.

## Moving to the next stage

Run `bin/step-next <id>` at the worktree root. It checks the work, commits a finished review, and prints
what comes next.

`bin/check-step`, `bin/step-next`, and the review diff compare against the last-fetched
`origin/<milestone>`, falling back to the local milestone branch if that ref is absent.

**If it refuses a review with no `## Questions for you` section,** add the section as below and run it
again. The review isn't committed until it has one.

**If it prints `Next: you`,** start nothing. Give the plan owner the `Why:` line in your final message. If
it also prints `Pull request:`, the step is ready for them: link it to this thread with
`link_pull_request` and put its URL in your final message. Name any question waiting for them there too.

**If the `Thread:` line is this thread's own title,** and you are the model on the `Model:` line, carry on
here with the printed prompt. That happens when the check fails after a build.

**Otherwise,** hand the printed prompt to the thread on the `Thread:` line, then finish:

1. Look for that title with `t3_thread_list`. If this step already has that thread, and it runs the model
   and provider on the `Model:` line, send it the prompt with `t3_thread_send`. It still has the context
   from its last stage. If several threads have the title, use the newest.
2. If not, or if the models were changed since that thread started, call `t3_thread_launch` once, with:
   - `title`: the `Thread:` value.
   - `message`: the prompt.
   - `workspaceStrategy`:
     `{"type":"existing_worktree","worktreePath":"<this worktree's absolute path>","branch":"<this branch>"}`
   - `modelSelection`: resolved from the `Model:` line, as below.

   If the call errors, check `t3_thread_list` before retrying, because the thread may already exist.

If neither works, say in your final message that the handover failed and which stage comes next.

The `Model:` line is who does this stage. It can also say where the model runs and at what effort, such as
`Gemini 4 Neon on Cursor, xhigh effort`. Use high effort when it doesn't say.

- Opus 5.5 on Claude (also the default provider):
  `{"instanceId":"claudeAgent","model":"claude-opus-5-5","options":[{"id":"effort","value":"high"},{"id":"fastMode","value":false}]}`
- GPT-6.2 Sol on Codex (also the default provider):
  `{"instanceId":"codex","model":"gpt-6.2-sol","options":[{"id":"reasoningEffort","value":"high"}]}`
- Anything else: find it in `orchestrator_capabilities`, under the named provider if there is one. If
  nothing matches, or several providers have it and the line doesn't say which, stop and ask the plan
  owner.

## Questions for the plan owner

Anything only the plan owner can decide goes in a `## Questions for you` section. The builder writes one in
the handoff. The reviewer adds its own questions to the builder's unanswered ones, and writes the full list
in the review. `bin/step-next` copies the latest review's section immediately after `## Context` in the
pull request description, and refuses a review without one. Write `None.` when there are no questions.

They answer from the description alone, so write for someone who hasn't read the code, the brief or the
review. Give each question a `###` heading that asks it in plain words, then:

- **Why it comes up.** What the app does here, and a real example with a character and what they'd see.
- **What happens if nothing changes.** What the step does now, and who would notice.
- **Options.** Two or three, labeled A, B and C. Say what the player would see with each and what it costs.
  Mark the one you recommend and say why.
- **What waits on it.** Whether the step can merge first, and which later steps need the answer.

Explain any term or file name the question needs. Don't send them to another file or finding for the
context. A question the plan or the code already answers isn't one to ask. Neither is a choice with an
obvious default, which belongs under "Choices the plan left open".

## Building

Run targeted tests and `bin/check-step --quick <id>` while building. Before committing the handoff,
temporarily break a few plausible behaviours one at a time. Name the test that fails for each and why,
strengthen any misses, undo just the mutation and confirm green. Skip this for work with no testable
behaviour. Simplify within scope. Record worthwhile changes spanning steps in the handoff with the
idea, benefit, source and rough size. Scope and size are warnings. Explain departures and coordinate
edits to another step's files first.

`bin/step-next <id>` runs the full `bin/check-step` once before offering each review. Read its report,
inspect any warnings, run independent targeted tests and try the real scenario. Repeat the full run
after code or base changes, or when the report is missing, stale or suspect. A review or log commit
alone doesn't invalidate it. Each run, including failures, records its output, commit, duration and
result under `$(git rev-parse --git-path sheet-checks)/<id>/` outside tracked files. Use the printed
path. After a machine transfer, rerun if the original evidence isn't available.

For new routes, tabs and states, export an array of cases from `frontend/scripts/a11y/pages/<screen>.js`
and list that file in the brief. The existing `pages.js` loader includes these in filename order. `bin/check-step` runs `npm run check:a11y` and the whole-sheet smoke test,
`npm run check:smoke`, when a step changes `frontend/`, and both need Chromium. A step that changes how
the list, tabs, header or sheet scroll behave may need to update `frontend/scripts/sheet-smoke.js`.

A step that changes what a screen or component looks like also gets Android screenshots, at normal and
double text size, from both the builder and the reviewer:

```
bin/android-shot /component-library --font-scale 1 --font-scale 2 --to <section> --to <section>
```

Look at each picture for text that's cut off, split mid-word or outside its shape. The web can't show
these, because it ignores the system text size. Name only the sections the step changed, since every
picture costs tokens. When touch, scroll, focus or keyboard handling changes, both agents also use
the affected flows in Expo Go on a device or emulator. Tap during momentum and immediately after a
switch, dismiss the keyboard, rotate and verify focus, selection and independent scroll positions.
Record device, actions, results and gaps separately from screenshots.
`frontend/README.md` has the options. If it refuses for lack of memory, say so in the handoff or review
and carry on.

`bin/step-next` takes a step's comparison page before each review, when the step has frames in
`docs/sheet-build/frames/<id>.json`. Use the same keyed shape as the legacy `frames.json`,
which remains the fallback for older steps. Each step owns one file. The page is in the step worktree's git-ignored
`docs/sheet-build/comparison/<id>/`. Taking one needs Docker and Chromium.

So a step that changes what a screen or a mockup frame looks like lists those frames there. An entry with a
`route` pairs the app with its mockup frame. To capture a specific character sheet tab, add
`?tab=<name>` (`play`, `stats`, `spells`, `gear` or `character`) to the route, which also works with
`bin/android-shot`. One with only `frame` and `mockup` is a mockup frame the app doesn't have yet.
Fixture comparisons can run side by side across worktrees because capture servers use ephemeral ports
and each worktree has its own Metro cache. Seeded comparisons take turns because they share port 3933
and the seeded comparison database, and leave the shared Postgres service running for other worktrees.

For an existing screen or mockup, add a short `"change"` string to each affected entry. Commit the
manifest and run `bin/compare-frames <id> --before` on the original code before editing. It captures
only annotated entries, using the app when a route exists and the mockup otherwise. Keep the ignored
`comparison/<id>-before/` directory through fixes. On transfer, bring that baseline or recreate it at
the recorded commit. Missing originals block comparison. Leave genuinely new frames unannotated.

When `bin/step-next` opens or refreshes the pull request, it puts the same pictures in the description. It
pushes them to the `screenshots` branch, which is never merged. The repository is public, so the pictures
are too: only ever take them of mockups and seeded characters.

## Changes the plan owner asks for

They review the step on its pull request. The thread they ask in does this:

1. Read their comments if they left any there: `gh pr view <url> --comments` for the general ones, and
   `gh api repos/{owner}/{repo}/pulls/<number>/comments` for the ones on lines.
2. Make the changes, commit them, and run `bin/check-step <id>`. If they change how a frame in
   the manifest looks, run `bin/compare-frames <id>` too, so the pull request gets new pictures.
3. Add what changed to the handoff and commit it. If that settles a must-fix or should-fix finding,
   say so in the last review file, update its `## Review summary`, and update its
   `Open must-fix findings:` line when must-fix findings changed.
4. If they answered a question, record the answer where the work that needs it will look: the brief when
   it's this step, or the later step's section in its [milestone plan](../character-sheet-build-plan.html#map).
   If that plan doesn't exist yet, use [open questions](../character-sheet-build-plan.html#open). Then take the
   question out of the last review's `## Questions for you`, leaving `None.` if it was the only one. A
   step can close with a question still open when nothing in it waits on the answer. Add that question to
   the plan first, under the step that needs it, because nobody reads a merged pull request again.
5. Run `bin/step-next <id>`. It pushes the branch and refreshes the pull request's description.

## Closing a step

When the plan owner approves the step, the thread they approve it in does this:

1. Run `git fetch origin <milestone>`. If the step doesn't contain the fetched milestone tip, merge it
   in and run `bin/check-step <id>`. Return changes to reviewed behavior, including conflict resolutions,
   to the reviewer before closing. Retake comparisons if the update changes the captured screens.
2. Write `docs/sheet-build/log/<id>.md` from the log entry template, all but the three usage lines. Use
   the brief's implementer and reviewer. The usage lines
   cover Claude, Codex and Antigravity, but Antigravity's limits aren't recorded, only its tokens. Add
   what the plan owner tells you of those. If a model ran on another provider, say in the entry that its
   usage isn't recorded.
3. Run `bin/step-next <id> --close`. It fills in usage and timings, commits the log entry, pushes the
   branch, merges the pull request, and deletes the branch on GitHub. The script serializes closes
   across this repository's worktrees and verifies the fetched milestone tip before committing the log
   and merging. This step's worktree stays, so the
   plan owner can still reply in its threads. The worktrees and local branches of steps that closed
   earlier are removed once every top-level T3 thread in them is settled, archived or deleted. Once a
   worktree is removed, the script drops its default test database and Rails worker databases. If it
   prints `Could not clean up` or warns that T3 threads could not be checked, tell the plan owner which
   worktrees were left, and carry on. If it prints `Could not drop test databases`, report the path it
   names and carry on. If it prints `Could not update the local <milestone>`, the pull
   request is still merged. Bring the local branch up to `origin/<milestone>` before the next step starts.
   If you can't, stop and tell the plan owner.
4. Check for newly eligible steps as below. Before starting integration, and again when it
   closes, follow "Finishing a milestone" below.

The closing log measures elapsed time from the first brief commit to the first handoff, summed check
durations in this worktree including retries, and committed review rounds. Decision wait is the interval
from the latest review commit to closing, including interruptions and merge work. It only approximates
waiting for approval. Local check totals can be incomplete after a transfer.

## Starting a step

Follow the prerequisites in the build plan. Steps run in plan order within a stream except where the
plan marks a parallel group. At a join, every listed prerequisite must have merged. Whoever closes the
last prerequisite handles the handoff. For milestone 2, report eligible steps to the ThinkPad
coordinator, who alone launches them. Before launching, fetch the milestone, check its log entries
and look for an existing step thread or branch.

Before launching siblings, confirm prerequisites, assigned machines, providers, models and efforts.
Check shared components, open questions and file ownership with active siblings. Give each shared
route, contract, fixture, dictionary or runner one owner. Resolve blocking decisions before starting
dependent work. Keep independent builds moving. Record assignments in the briefs and report newly
eligible steps to the coordinator. Only the coordinator schedules starts, publication and closes
across machines. Local locks cannot protect another machine.

The milestone's first step needs its branch. Create a local `feature/sheet-m<n>` from
`origin/main` and push it.

Run `bin/step-next <next id>` to get the `Model:`, `Thread:` and prompt, and launch the thread with them as
above, but with this `workspaceStrategy`:
`{"type":"worktree","baseRef":"feature/sheet-m<n>","branch":"sheet-m<n>/<next id>-<slug>","startFromOrigin":true}`

When the plan owner names who should build or review, pass that on the command. Put any provider after
`on`, and any effort after a comma, because later stages only see what the brief records:

```
bin/step-next F2 --implementer "Gemini 4 Neon on Cursor"
```

Launch the printed `Model:`. The brief then records those names, so the review and the fixes use them too.

## Finishing a milestone

1. **Before integration**, fetch the milestone and main. Give a fresh reviewer the full
   `git diff origin/main...origin/feature/sheet-m<n>`, step handoffs and review notes. Consolidate
   cross-step ideas and look for duplicate logic, inconsistent behaviour, unnecessary abstractions and
   redundant tests. Report source, affected files, benefit, risk and approximate size for each. The owner
   selects what to pursue. Complete accepted changes on reviewed step branches before integration.
   Record decisions and deferrals in the integration handoff.
2. **Integration** is a normal reviewed step. Exercise the definition of done against seeded Rails,
   including native and web interactions, and record gaps. Merge the approved integration PR.
3. **After integration**, fetch main and the milestone again. On the clean, fetched milestone tip run
   `bin/check-milestone`. It reports the base and tip, runs the complete frontend suite, accessibility
   and smoke checks, starts Postgres and runs Rails CI regardless of changed paths. Inspect the report.
4. Give a fresh independent reviewer the full diff against fetched main and the definition of done.
   Trace interactions across steps, reproduce plausible failures and inspect the final evidence. Report
   findings separately from the integration step review. Put both commit IDs, results, remaining risks
   and owner decisions in the milestone PR. Fix issues through approved branches, repeat checks on
   any new tip and return affected interactions to review before seeking approval to merge into main.
