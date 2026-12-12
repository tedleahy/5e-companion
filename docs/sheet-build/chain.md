# The chain for milestone 0

Steps 0.2a to 0.2c ran by hand through T3 threads. Each stage was a fresh thread in the step's
worktree, which did its stage, started the next thread as its last action, and stopped. From step 0.3
on, the timer starts every agent stage, as "Unattended running" says. The plan owner approves briefs
and steps, in a thread or by hand.

A step goes: brief, then you, then tests, build round 1 and review round 1. Must-fix findings add build
and review round 2, then an escalation round 3. Then it comes to you, and closing it starts the next
step's brief.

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
    mustFix1 -- "no" --> owner{"You approve<br/>the step?"}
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
    owner -- "approved" --> close["Close the step:<br/>log, pull request, merge"]
    close -- "unless the step was 0.2c" --> brief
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

If it prints `Next: you`, start no thread. Give the plan owner the `Why:` line in your final message.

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
  > with its `Why:` line. Otherwise, start the thread it names as "Starting the next thread" in
  > `docs/sheet-build/chain.md` says, then send your final message.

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

Then stop. Your final message lists the decisions the plan left open and how the brief settles them,
so the person who owns the plan can overrule them. When they say to go ahead, commit any changes they
asked for and run `bin/step-next <id> --approve`. The timer starts the tests. With the timer stopped,
start the next thread as "Starting the next thread" says.

## tests (GPT-6.2 Sol)

Follow the prompt, then start the next thread as above. The instructions are in
`docs/sheet-build/templates/tests-prompt.md`.

## build (the brief's implementer, then Opus 5.5)

Follow the prompt, then start the next thread as above. The instructions are in
`docs/sheet-build/templates/build-prompt.md`.

## review (GPT-6.2 Sol)

Follow the prompt, then start the next thread as above. The instructions are in
`docs/sheet-build/templates/reviewer-prompt.md`.

## Closing a step

When the person who owns the plan approves the step, the thread they approve it in does this:

1. Write `docs/sheet-build/log/<id>.md` from the log entry template, all but the two usage lines.
   Use their review time if they gave it.
2. Run `bin/step-next <id> --close`. It fills in the usage lines, commits the log entry, pushes the
   branch, opens and merges the pull request, and removes the worktree and branch. It prints the pull
   request's URL.
3. Link that pull request to this thread if `link_pull_request` is listed.
4. For every step, 0.2c included, create the next step's worktree from the main checkout:
   `git worktree add -b sheet-m<n>/<next id>-<slug> ~/.t3/worktrees/5e-companion/sheet-m<n>-<next id>-<slug> feature/sheet-m<n>`.
   `--close` has already fetched the milestone branch. The timer starts its brief. The next step is
   the one after this in the plan's milestone section.

## Unattended running

`bin/step-next --run` starts each step's next agent stage, one agent at a time, in the step's own
worktree. A systemd user timer calls it 30 minutes after the last run finished. It carries on through
a step's stages until the step needs you, then notifies you.

### Setting it up

1. `~/.config/environment.d/999-local-bin.conf` puts `~/.local/bin`, where `claude`, `codex` and
   `cursor-agent` live, on the user manager's `PATH`. Without it every agent exits 127. It holds:

   ```
   PATH=${HOME}/.local/bin:${PATH}
   ```

2. Make the runner checkout from the main checkout, once 0.2c is merged:
   `git worktree add --detach ~/projects/5e-companion-worktrees/sheet-runner feature/sheet-m0`.
   It isn't a step worktree, so no agent runs in it.
3. Link the units and start the timer:

   ```
   systemctl --user link ~/projects/5e-companion-worktrees/sheet-runner/docs/sheet-build/timer/sheet-step.service ~/projects/5e-companion-worktrees/sheet-runner/docs/sheet-build/timer/sheet-step.timer
   systemctl --user enable --now sheet-step.timer
   ```

4. If the timer should run while you're logged out, run `loginctl enable-linger`.

After each merge, update the runner with `git -C ~/projects/5e-companion-worktrees/sheet-runner checkout --detach feature/sheet-m<n>`,
then `systemctl --user daemon-reload` if the unit files changed.

### Working by hand

Stop the timer before you work in a step worktree yourself: `systemctl --user stop sheet-step.timer`.
A run already going finishes first, so wait until `systemctl --user is-active sheet-step.service` stops
saying `activating`. Start it again with `systemctl --user start sheet-step.timer`.

### Where things are

- Each agent run's output is in the step worktree's `docs/sheet-build/runs/<id>/`, as
  `<UTC time>-<stage>-<tool>.jsonl` and `.err`. A resumed build adds `-resume`. The agent's final
  message is the last line of its `.jsonl`.
- Comparison pages are in the step worktree's `docs/sheet-build/comparison/<id>/`, git-ignored.
  Taking them needs Docker and Chromium on the timer's host.
- A stopped step has `docs/sheet-build/runs/<id>/stopped` in its worktree, holding the reason.
- A stopped timer has `docs/sheet-build/runs/timer-stopped` in the runner, holding the reason.
- A diagnosis is committed to the step branch as `docs/sheet-build/diagnoses/<id>.md`.
- Every notification is also in the journal: `journalctl --user -u sheet-step.service`.

### Notifications

- `Step <id> waits for you`: do what the `Why:` line says, such as approving the brief or the step.
- `Step <id> stopped`: read the reason and the step's runs, put the step right, then delete the
  `stopped` file the notification names. The next run picks the step up again.
- `The queue is full`: two steps wait for you, so no agent starts. Clear one of them.
- `The timer stopped`: three attempts in a row on a step made no commit, or a day passed with no
  progress on any step, which usually means a weekly or monthly limit. Read the diagnosis if the
  notification names one, then delete `timer-stopped` in the runner. The timer stays enabled, so the
  next run starts again.
