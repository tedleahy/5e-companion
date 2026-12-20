# Step B5d: Required scores and manual action numbers

Milestone branch: feature/sheet-m1     Step branch: sheet-m1/B5d-required-scores-and-manual-actions
Implementer: GPT-6.3 Astra on Codex, medium effort
Reviewer: Opus 5.5
Depends on: B6a
Expected size: about 160 lines of code, not counting tests

## Goal
Resolve B6a findings 9 and 10. Every saved character has six scores. Manual actions keep
their distances and show their saved numbers without guessing from prose.

## Must be true when it's done
1. All six character score columns reject null and have no default. All seven seeds have
   scores from their first save, including Mudge, Kethra and Orik (B5d, data model).
2. Sheet calculations and API ability rows assume complete scores. Kethra has +1 initiative,
   AC 18 by override and unknown speed. Frame 62 and the accessibility examples have no
   missing-score warning. Other warnings still work (B5d, sparse sheet).
3. Manual state accepts whole feet for reach, range_normal and range_long instead of range
   text. Pact blade has reach 5. Attack rows preserve reach and range together and distinguish
   even short ranges from reach (Brenna fixture, B6a finding 10).
4. Other manual actions show signed hit bonus, damage and type, save DC and distances when
   supplied, followed by player text, in the existing summary (B5d, B6a finding 10).

## Choices the plan left open
Use class-appropriate scores for the three list-only characters, including Dexterity 12 for
Kethra. Backfill missing seed scores on upgrade, leaving existing choices intact. Require
nonnegative integer feet and a normal range for long range so the contract can represent it.
Use slash-separated ranges and comma-separated details like the attack table.

## Needs the plan owner
None.

## Allowed paths
```allowed
backend/app/models/character_action.rb
backend/app/services/sheet*.rb
backend/app/services/sheet_actions/**
backend/db/migrate/**
backend/db/structure.sql
backend/db/seeds/**
backend/test/fixtures/characters.yml
backend/test/models/**
backend/test/services/sheet*.rb
backend/test/controllers/api/v1/characters_controller_test.rb
contracts/character-sheet/contract.test.mjs
frontend/src/api/character-sheet.ts
frontend/src/screens/character-sheet/index.test.tsx
frontend/src/screens/character-sheet/stats/**
frontend/src/screens/component-library*.tsx
frontend/src/components/warning-strip.test.tsx
frontend/scripts/a11y/pages.js
mockups/character-sheet.html
docs/data-model.md
docs/sheet-build/**
```

## Not in this step
Draft or creation UI, spell and feature summaries, endpoint and serializer, new warning
behavior, parsing arbitrary old action descriptions, or changing attack and action response shapes.
