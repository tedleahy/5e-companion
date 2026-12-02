# Step <id>: <title>

Milestone branch: feature/sheet-m<n>     Step branch: sheet-m<n>/<id>-<slug>
Implementer: <model>     Depends on: <steps, all merged>
Expected size: about <n> lines of code, not counting tests

## Read first
- AGENTS.md, all of it.
- docs/character-sheet-build-plan.html#ground (rules for every step).

## Outcome
<One paragraph: what exists when this step is done.>

## Inputs
- Frames: <phone numbers, d and t numbers>, rendered with ./mockups/shoot.sh character-sheet <frames>
- Design system: <sections of docs/design-system.html>
- Fixtures: <paths>
- Decisions that apply: <copied from the plan, not linked>

## Tests already written
<Paths. They fail now and must pass. Edit one only if it's wrong, and list the edit and the reason under the handoff's "Tests I changed".>

## Allowed paths
```allowed
frontend/src/screens/character-sheet/play/**
frontend/src/screens/character-sheet/play.test.tsx
docs/sheet-build/**
```

## Out of scope
<What a neighbouring step owns.>

## Deliberately not handled
<Inputs and cases this step won't handle, so nobody builds or reviews them.>

## Known pitfalls
<From the review checklist and the log: findings that keep coming back.>

## Finish
Commit each time another test passes, so a usage limit costs little. Run bin/check-step <id>.
Commit to the step branch as conventional commits.
Write docs/sheet-build/handoffs/<id>.md from the handoff template.
