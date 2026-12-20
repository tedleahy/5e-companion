# Step B6a: Attacks and actions

Milestone branch: feature/sheet-m1     Step branch: sheet-m1/B6a-attacks-and-actions
Implementer: GPT-6.3 Astra on Codex, medium effort
Reviewer: Opus 5.5
Depends on: 1.1, B1 through B5c
Expected size: about 520 lines of code, not counting tests

## Goal
Build read-only Play attacks and actions for B7 from character and catalog records, matching
the four contract fixtures and the build plan's Rules section.

## Must be true when it's done
1. Manual attacks lead with their saved numbers and properties. Then list every uncontained
   weapon, equipped first then item order. Apply melee Strength, ranged Dexterity, better of
   either for finesse, category or specific proficiency to hit, reach, thrown/ranged distances,
   versatile dice and lance note. Dueling adds two damage only to a sole wielded one-handed
   melee weapon (Brenna, Thorn, Vesper). Missing scores leave unknown bonuses nil.
2. Follow with damaging attack/save cantrips by oldest surviving grant, then only flagged
   recurring leveled spells by level and name. Require a prepared or always-prepared path,
   group by spell, use effective casting numbers, action cost, range, character or slot level
   dice, MOD and upcast note (fixed, Pact or base level). Include feat and catalog notes,
   Eldritch blast beams, Agonizing and Repelling blast (Rules, all four attack fixtures).
3. Group actions in contract order. Attack leads for Extra attack, then eligible spells, Cast
   a spell for leveled casters with distinct ready spell and remaining slot counts, features,
   Common actions. Opportunity attack uses the first melee attack. Preserve manual non-attack
   actions and handle sparse sheets (Rules, all four action fixtures and Kethra).
4. Spell actions require dedicated uses or active concentration with a recurring action.
   Show path and concentration marks, healing at the chosen level including Disciple of life,
   and Hex's move (Brenna, Alarra).
5. Manifest actions follow Character feature groups. Replace Channel divinity with Turn undead.
   Show cleric save, Destroy undead threshold, Preserve life pool and Channel marks, Dark One's
   blessing, Action surge and Second wind counts and healing, Cunning action, Portent uses
   and Sneak attack dice (all four fixtures).

## Choices the plan left open
Use the oldest eligible path for the roll, preferring a dedicated-use path for spell actions.
Count ready leveled spells once across sources, using prepared wording for preparing classes.
Use saved feature position within class/subclass groups in class order. Recognize manual Portent
by its subclass feature and matching resource. Use Thorn's special attack wording for Extra
attack. Put manual actions after features in their group, mapping other to no action. Without
a melee attack omit Opportunity attack. Use source-prefixed IDs for mixed lists.

## Needs the plan owner
None.

## Allowed paths
```allowed
backend/app/services/sheet_attacks.rb
backend/app/services/sheet_attacks/**
backend/app/services/sheet_actions.rb
backend/app/services/sheet_actions/**
backend/app/services/sheet_spell_roll.rb
backend/config/srd/summaries.yml
backend/test/services/sheet_attacks_test.rb
backend/test/services/sheet_actions_test.rb
backend/test/services/sheet_spell_roll_test.rb
docs/sheet-build/**
docs/character-sheet-build-plan.html
```

## Not in this step
Spell tab summaries including Scorching ray and Spirit guardians (B6b), feature and item lines
and warnings (B6c), endpoint, serializer and golden request tests (B7), UI, contracts and editing.
