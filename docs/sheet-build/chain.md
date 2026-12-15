# The chain for milestone 0

Each stage is a fresh T3 thread in the step's worktree. A thread does its stage, starts the next thread
as its last action, and stops. The step's id comes from the message that started the thread. The plan
owner approves briefs and steps in those threads.

Step 0.3 ran from a timer instead. That was removed afterwards, because the agents couldn't be seen or
steered in T3.

A step goes: brief, then you, then tests, build round 1 and review round 1. Must-fix findings add build
and review round 2, then an escalation round 3. Then it comes to you as a pull request, and closing it
starts the next step's brief.

```mermaid
flowchart TD
    brief["brief<br/>Opus 5.5"] --> ownerBrief{"You approve<br/>the brief?"}
    ownerBrief -- "changes" --> brief
    ownerBrief -- "go ahead" --> tests["tests<br/>GPT-6.2 Sol"]
    tests --> build1["build round 1<br/>the brief's implementer"]
    build1 --> gate1{"Check passes?"}
    gate1 -- "no" --> build1
    gate1 -- "yes" --> review1["review round 1<br/>GPT-6.2 Sol"]
    review1 --> mustFix1{"Must-fix<br/>findings?"}
    mustFix1 -- "no" --> owner{"You approve the<br/>pull request?"}
    mustFix1 -- "yes" --> build2["build round 2<br/>the brief's implementer"]
    build2 --> gate2{"Check passes?"}
    gate2 -- "no" --> build2
    gate2 -- "yes" --> review2["review round 2<br/>GPT-6.2 Sol"]
    review2 --> mustFix2{"Must-fix findings,<br/>and the implementer<br/>is Grok 4.7?"}
    mustFix2 -- "no" --> owner
    mustFix2 -- "yes" --> build3["build round 3<br/>Opus 5.5"]
    build3 --> gate3{"Check passes?"}
    gate3 -- "no" --> build3
    gate3 -- "yes" --> review3["review round 3<br/>GPT-6.2 Sol"]
    review3 --> owner
    owner -- "approved" --> close["Close the step:<br/>log, merge"]
    close --> brief
```

A stage that gets stuck starts no thread, and the step comes to you from there.

## Every stage

- Read AGENTS.md and `docs/sheet-build/briefs/<id>.md` first. The brief's instruction to commit
  overrides AGENTS.md's rule about committing.
- Templates live in `docs/sheet-build/templates/brief.md`,
  `docs/sheet-build/templates/reviewer-prompt.md`, `docs/sheet-build/templates/handoff.md` and
  `docs/sheet-build/templates/log-entry.md`.
- Run tools through `env mise exec --`. If `frontend/node_modules` is missing, run
  `env mise exec -- bin/setup` once.
- Stage files by name, never with `git add -A` or `git add .`.
- Leave alone any uncommitted change you didn't make. Don't stage it.
- If you're stuck, or the brief turns out to be wrong, don't start the next thread. Say what happened in
  your final message.

## Starting the next thread

Run `bin/step-next <id>` at the worktree root.

If it prints `Next: you`, start no thread. Give the plan owner the `Why:` line in your final message. If
it also prints `Pull request:`, the step is ready for them to review. Link that pull request to this
thread if `link_pull_request` is listed, and put its URL in your final message. If Grok 4.7 built any
of the step, run `bin/cursor-usage` too. When it says T3 Code's Cursor usage is out of date, ask them to
open T3 Code's usage page before they approve, so the log gets Grok's tokens.

Otherwise, call `t3_thread_launch` once, with:

- `title`: `Step <id> <Next value>`, using the `Next:` line.
- `workspaceStrategy`:
  `{"type":"existing_worktree","worktreePath":"<this worktree's absolute path>","branch":"<this branch>"}`
- `modelSelection`: the entry below for the `Model:` value.
- `message`: the prompt, then the handover paragraph below with `<id>` filled in. The prompts are
  written to stand alone, so without this paragraph a thread stops when its stage is done and nothing
  starts the next one.

  > This is a T3 thread, and starting the next stage is part of your job. When your stage is done,
  > run `bin/step-next <id>` at the worktree root. If it prints `Next: you`, start no thread and end
  > with its `Why:` line and any pull request it prints. Otherwise, start the thread it names as
  > "Starting the next thread" in `docs/sheet-build/chain.md` says, then send your final message.

  For a review, put this before the handover paragraph, with the `Run:` line's file filled in:

  > Nothing saves your final message in a T3 thread. Write the whole round to `<file>` yourself and
  > don't commit it. The `bin/step-next` run in the next paragraph commits it.

If the tool isn't listed and `T3_ACP_MCP_NODE` is set, make the same call through the terminal:

```
ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" ${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call t3_thread_launch '<json>'
```

If neither works, stop and say in your final message that the handover failed and which stage comes
next. If a call errors, check `t3_thread_list` before retrying, because the thread may already exist.

Model selections:

- Grok 4.7:
  `{"instanceId":"cursor","model":"grok-4.7","options":[{"id":"fastMode","value":true},{"id":"contextWindow","value":"256k"}]}`
- GPT-6.2 Sol:
  `{"instanceId":"codex","model":"gpt-6.2-sol","options":[{"id":"reasoningEffort","value":"high"}]}`
- Opus 5.5:
  `{"instanceId":"claudeAgent","model":"claude-opus-5-5","options":[{"id":"effort","value":"high"},{"id":"fastMode","value":false}]}`

## brief (Opus 5.5)

Read AGENTS.md, then `#ground`, `#workflow`, `#templates` and the step's own section of
`docs/character-sheet-build-plan.html`. Write the brief from the step brief template, with
`feature/sheet-m0` as the milestone branch and this worktree's branch as the step branch. Save it to
`docs/sheet-build/briefs/<id>.md`, and commit it.

A step that adds a route, tab or state lists `frontend/scripts/a11y/pages.js` in its allowed paths, so
its build can add a page for each. `bin/check-step` runs `npm run check:a11y` when a step changes
`frontend/`, and that needs Chromium.

Then stop. Your final message lists the decisions the plan left open and how the brief settles them,
so the person who owns the plan can overrule them. When they say to go ahead, commit any changes they
asked for and run `bin/step-next <id> --approve`. Then start the next thread as "Starting the next
thread" says.

## tests (GPT-6.2 Sol)

Follow the prompt, then start the next thread as above. The instructions are in
`docs/sheet-build/templates/tests-prompt.md`.

## build (the brief's implementer, then Opus 5.5)

Follow the prompt, then start the next thread as above. The instructions are in
`docs/sheet-build/templates/build-prompt.md`.

## review (GPT-6.2 Sol)

Follow the prompt, then start the next thread as above. The instructions are in
`docs/sheet-build/templates/reviewer-prompt.md`.

## Changes the plan owner asks for

They review the step on its pull request. The thread they ask in does this:

1. Read their comments if they left any there: `gh pr view <url> --comments` for the general ones, and
   `gh api repos/{owner}/{repo}/pulls/<number>/comments` for the ones on lines.
2. Make the changes, commit them, and run `bin/check-step <id>`.
3. Add what changed to the handoff and commit it. If that settles the last review's must-fix findings,
   say so in the review file and update its `Open must-fix findings:` line.
4. Run `bin/step-next <id>`. It pushes the branch and refreshes the pull request's description.

## Closing a step

When the person who owns the plan approves the step, the thread they approve it in does this:

1. Write `docs/sheet-build/log/<id>.md` from the log entry template, all but the three usage lines.
   Use their review time if they gave it.
2. Run `bin/step-next <id> --close`. It fills in the usage lines, commits the log entry, pushes the
   branch, merges the pull request, and deletes the branch on GitHub. It prints the pull request's URL.
   This step's worktree stays, so the plan owner can still reply in its threads. The worktrees and
   local branches of steps that closed earlier are removed. If it prints `Could not clean up`, tell the
   plan owner which worktree was left, and carry on.
   If it prints `Could not update the local <milestone>`, the pull request is still merged. Fix that
   branch before step 4, because the next step's scope check compares against the local branch. If you
   can't, stop and tell the plan owner.
3. Link that pull request to this thread if `link_pull_request` is listed and it isn't linked yet.
4. If this was the milestone's last step, stop and tell the plan owner the milestone is ready for
   their decisions. Otherwise, start the next step's brief. Launch it with Opus 5.5 and
   `{"type":"worktree","baseRef":"feature/sheet-m<n>","branch":"sheet-m<n>/<next id>-<slug>","startFromOrigin":true}`,
   with the message `You are the brief stage of step <next id>. Follow docs/sheet-build/chain.md.`
   The next step is the one after this in the plan's milestone section.

## Comparison pages

`bin/step-next` takes a step's comparison page before each review, when the step has frames in
`docs/sheet-build/frames.json`. The page is in the step worktree's git-ignored
`docs/sheet-build/comparison/<id>/`, and goes with the worktree when a later step closes. Taking
one needs Docker and Chromium.
