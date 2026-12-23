# Step <id>: <title>

Milestone branch: feature/sheet-m<n>     Step branch: sheet-m<n>/<id>-<slug>
Implementer: <copied from the build prompt>
Reviewer: <copied from the build prompt>
Depends on: <steps, all merged>
Expected size: about <n> lines of code, not counting tests

<!-- Keep this to about a page. Say what has to be true, not how to build it. -->

## Goal
<One paragraph: what exists when this step is done.>

## Must be true when it's done
<A numbered list. A test, or using the app, can check each line. Name the frame, design system section
or fixture a line comes from.>

## Choices the plan left open
<Each with the option taken and why, or "None".>

## Needs the plan owner
<Anything only they can decide, with a recommendation, or "None". Work stops here until they answer.>

## Allowed paths
```allowed
frontend/src/screens/character-sheet/play/**
frontend/src/screens/character-sheet/play.test.tsx
docs/sheet-build/briefs/<id>.md
docs/sheet-build/handoffs/<id>.md
docs/sheet-build/reviews/<id>-round-*.md
docs/sheet-build/frames/<id>.json
frontend/scripts/a11y/pages/<id>.js
```

## Parallel work
<Machine, shared decisions and owners of any common files. Name any existing visuals needing a baseline.>

## Not in this step
<What a neighbouring step owns, and inputs this step won't handle, so nobody builds or reviews them.>
