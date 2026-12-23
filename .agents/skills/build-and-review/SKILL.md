---
name: build-and-review
description: Build a change in a T3 Code thread, have a model from another provider review it, fix what it finds, then open a pull request. Use only when the user asks for it, by name or by asking for a build with an independent review. Not for steps of the character sheet build plan, which follow docs/sheet-build/chain.md.
---

# Build and review

One model builds a change. A second model reviews it, and the first fixes what the review finds. Then the
first opens a pull request for the user to approve and merge, so an open one means the reviews are over.
Don't commit briefs, handoffs, review files or log entries. The threads and the pull request are the
record.

If the work is already built, start at [Review](#3-review).

## Models

| Role | Default | Target |
|---|---|---|
| Implementer | Opus 5.6, high effort | `{"providerInstanceId":"claudeAgent","model":"claude-opus-5-6","options":{"effort":"high"}}` |
| Reviewer | GPT-6.3 Astra, medium effort | `{"providerInstanceId":"codex","model":"gpt-6.3-astra","options":{"reasoningEffort":"medium"}}` |

- Models the user names in the prompt replace these. Keep the default for a role they don't mention, with
  one exception. If they name a GPT model as the implementer and don't name a reviewer, use Opus 5.6 high
  as the reviewer, so GPT doesn't review its own work. A reviewer the user names always stands.
- If several providers offer a model, use its official one: `claudeAgent` for Claude models, `codex` for
  GPT and `antigravity` for Gemini. Don't use a third-party provider, such as Cursor or OpenRouter, unless
  the user asks for it. If it's unclear which provider to use, stop and ask.
- Call `orchestrator_capabilities` before you start. It lists the models and options available, and gives
  this thread's own model and effort as `inheritedModel` and `inheritedOptions`.
- If a model isn't available from its official provider, stop and tell the user. Never pick a substitute.

## 1. Set up

**Base branch.** Use the one the user names. Otherwise use the branch this thread is on if it's `main` or
a milestone branch (`feature/...`), or the branch this thread's worktree was created from. Ask if it's
still unclear. The pull request targets the same branch.

**Questions.** If the task needs a decision only the user can make, ask before any building starts. Pick
the obvious option for anything else, and list those choices in the pull request.

**Where to build.** Never build in the project's main checkout.

- **This thread is running the implementer's model and effort.** Build here. Check
  `t3_worktree_status`, and if the thread isn't in a worktree, call `t3_worktree_handoff` with a new
  branch, the base branch and `startFromOrigin: true`. Make it the last call of the turn, with a
  `continuationPrompt` that says to carry on from "Build" in this skill.
- **It isn't.** Call `t3_thread_launch` once, then give the user the link and finish. The new thread does
  everything from "Build" onwards. Pass:
  - `modelSelection`: the implementer. The provider goes in `instanceId` here.
  - `workspaceStrategy`:
    `{"type":"worktree","baseRef":"<base>","branch":"<new branch>","startFromOrigin":true}`
  - `message`: the whole task, because the thread can't see this conversation. Include the user's
    requirements, decisions already made, what must not change, the base branch and the reviewer. Tell it
    to read this file, by absolute path, and start at "Build" as the implementer.

  If the call errors, check `t3_thread_list` before retrying, because the thread may already exist.

**Several tasks.** Give each its own implementer thread, branch and pull request. Run them side by side
only when they won't change the same files. Otherwise start the next once the one before it has merged.

## 2. Build

1. Read AGENTS.md. If dependencies are missing, run `env mise exec -- bin/setup`.
2. Make the change, with tests for the behavior it adds or fixes. For a bug, see the test fail before you
   fix it.
3. Run the checks for what you changed. For `frontend/`, that's `npm run check`, plus
   `npm run check:a11y` and `npm run check:smoke` if the change affects a screen. For `backend/`, it's
   `bin/ci`. Skip any the base branch doesn't have yet.
4. Try the change for real, in the running app, API or script. If it changes how something looks, take
   Android screenshots at normal and double text size with `bin/android-shot`, if the branch has it.
5. Commit, staging files by name. Don't open a pull request yet.

## 3. Review

Call `delegate_task` with `role: "review"`, the reviewer as `target`, and the default shared checkout. Then
follow the `next` it returns. Its result wakes this thread, so don't poll. Leave the files alone until it
arrives, because the reviewer is reading them.

The reviewer sees none of this conversation. Fill in this brief:

```
Review a branch before its pull request opens. Don't edit files, commit, push, comment on GitHub or
start subagents.

Worktree: <absolute path>
Branch: <name>
Diff: git diff origin/<base>...HEAD, at commit <sha>
Task: <the original task in full, with the user's requirements and decisions>
Out of scope: <what the task leaves alone>
Checks already run: <each with its result>
Look hardest at: <where you're least confident, and why>

Read AGENTS.md, the diff and the code around it. Check that the change does what the task asks, then look
for what the tests miss. Rerun checks and try the change where that would settle a question.

Tie each finding to a concrete failure: the inputs or state, then what goes wrong. Reproduce it where you
can, and say whether you did. Label each one:
- must-fix: wrong behavior or an accessibility failure someone could plausibly hit, a missing requirement,
  lost test coverage of app behavior, or a failed check.
- should-fix: works but will cost later, such as duplication, needless code, or a clear way to make the
  change simpler. Also failures too rare to be must-fix.
- question: only the user can decide.
Leave out style, including AGENTS.md's formatting preferences.

For each finding give an ID, the label, file:line, the problem, the evidence and a suggested fix. End with
"Open must-fix findings: <n>".
```

If a review fails or stops early, don't review your own work in its place or open the pull request. Tell
the user what happened and ask how to carry on.

## 4. Fix and recheck

There are up to three review rounds. After round 1, and after round 2 if there is one:

1. Check each finding against the code before acting on it. Reviewers get things wrong.
2. Fix every valid finding, both must-fix and should-fix. Add a test where one could have caught the
   problem.
3. If you disagree with a finding, leave the code alone and write down your evidence.
4. If a should-fix finding would make the change much bigger, leave it for the user. If a must-fix finding
   would, stop and ask them.
5. Rerun the affected checks and commit.

Then run another round if you changed any code or tests, or disputed a must-fix finding. Simplifications
need this as much as bug fixes do, because they can break cases the tests don't cover. Otherwise the
reviews are done.

For each new round, start a new `delegate_task` with the same reviewer. Send the original brief, every
finding so far, what you did about each one, and the diff since the last reviewed commit. Ask it to check
only whether those findings are settled and whether the fixes broke anything or can be simpler.

Stop after round 3, whatever it finds. Don't fix anything else, because no other model would check it.

## 5. Open the pull request

Call `pull_request_create` with the base branch and `stack: false`. If the branch already has an open pull
request, push to it and update its description instead.

Write the description in this order, leaving out Questions or Must-fix findings if there are none:

- `## Context`: why the change was needed and how it helps, as AGENTS.md describes.
- `## Questions`: anything only the user can decide, from you or the reviewer. Give the options and the one
  you recommend, for someone who hasn't read the code.
- `## Must-fix findings`: each one still open or disputed, with what goes wrong and your evidence if you
  disagree.
- `## Changes`: what changed, and the choices you made.
- `## Verification`: the checks you ran and any gaps. Then the reviewer's model, the number of rounds, what
  was fixed, and each should-fix finding you left, with the reason.

Don't merge. Finish with a message that gives the pull request's URL, what changed, the check results, the
review's outcome, any must-fix finding still open, and any questions.

If the user later asks for another review, use the same reviewer and brief, covering the commits since the
last one. Then update the pull request.
