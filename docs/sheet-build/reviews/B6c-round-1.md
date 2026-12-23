# Review: step B6c, round 1

## Questions for you

None.

## Review summary

I checked the brief against the plan's B6c entry, its Rules (feature groups, item lines, summaries,
rule handlers) and the four fixtures. Then I checked the tests against each "Must be true" line, ran
`bin/check-step B6c` (passed), and ran both services against the seeded development database for all
seven characters, plus some edge cases inside rolled-back transactions. Every line under "Must be true"
has a test that would catch a plausible regression, and the seeded output matches the handoff.

Findings: 0 must-fix, 2 should-fix, 0 questions. Both should-fix findings were fixed on 21 December at
the plan owner's request. The same change removed the duplication with B6b and `SheetResources`: number
words, manifest lookups, level tables and class feature lines. See the handoff.

- **should-fix (fixed):** `SheetFeatures` rebuilds four rule handlers that `SheetActions::FeatureRules` already
  has: Preserve life, Dark One's blessing, Sneak attack and Second wind's healing. It also copies that
  class's lookup that finds a subclass owner by resource name. The plan says each step builds only the
  handlers it's the first to need, and the brief didn't point the builder at the existing ones. The
  copies have already drifted apart: a level 1 warlock with Charisma 6 sees "1 temporary hit point" on
  the Character tab and "1 temporary hit points" in Actions (reproduced). Share one handler per feature.
- **should-fix (fixed):** Some code can never run. The range clause in `SheetItems#weapon_summary` is for a ranged
  weapon with neither ammunition nor thrown, and no SRD weapon is like that. The level formulas behind
  Arcane recovery and Sneak attack can't run either, because an SRD class row always has its level table.
  None of these lines are tested, and deleting them leaves the brief and tests satisfied. Correction
  after GPT-6.3 Astra's review of the fixes: homebrew ranged weapons do reach the range clause, so it
  stays, with a regression test. The Sneak attack fallback is gone, and Arcane recovery's moved to
  `SheetResources`, where manual classes use it.

Scope: every changed file is inside the allowed paths. `summaries.yml` only appends to the `equipment`
section, and it merges cleanly with the active sibling `sheet-m1/B6b-spell-summaries`. The handoff
matches the diff. At 359 lines the step is about 100 over the brief's estimate, and the duplicated
handlers explain part of that.

## The brief against the plan

The brief follows the plan's B6c entry and its Rules:

- **Feature groups.** The order is class, subclass, race with subrace, background, each feat with its
  level, then manual rows. That matches the plan, and the labels match the fixtures.
- **Item lines.** Weapons, armor, shields, containers, then the manifest or the grant, all as the plan
  says. The brief adds two things the plan doesn't spell out, both taken from the fixtures, so they're
  fine. It puts `notes` before the grant origin, which Alarra's "Material for Revivify" and the
  waterskins' "Full" need. It also adds the Ring of spell storing line ("Rare. 3 of 5 levels stored.").
- **Handlers.** The brief covers every B6c handler on the plan's "Rule handlers the fixtures need" list.
  It adds Arcane recovery, Sneak attack and Expertise, which Vesper's fixture needs. Dark One's own luck,
  Dueling and Remarkable athlete get static manifest lines, which is all the Character tab needs.
- **No B6b overlap.** No handler here is one that B6b, the spell step, also needs, so the plan's "stop
  and ask" rule doesn't apply.

One gap: the plan says "Each of B6a to B6c builds the handlers listed in rules that it's the first to
need". B6c isn't the first to need Preserve life, Dark One's blessing, Sneak attack or Second wind,
because `backend/app/services/sheet_actions/feature_rules.rb` already has them for the Actions list. The
brief doesn't mention them, so the builder wrote second copies. See should-fix 1.

The brief hasn't changed since it was first committed. The Implementer and Reviewer lines are taken as
given.

## The tests against the brief

1. **Group order, labels and empty sheets.** The golden test covers all four fixtures, including
   subrace merging (Rock gnome's subrace traits) and the background label. The reorder test moves
   Wizard after Rogue and checks that Divination follows its class. Added Tough, Lucky and a manual row
   cover the feat labels with and without a level, and `Other`. Kethra covers the empty list.
2. **Position order and nesting.** Moving Repelling blast changes the order of the children. Deleting
   Eldritch invocations promotes its children. Draconic ancestry covers nesting for traits. The golden
   test covers Pact of the blade and Dueling staying top-level.
3. **Summaries.** Each dynamic handler has its own level table, and Channel divinity has a paladin case.
   Expertise has cases for overrides and for bard. Another test checks that a homebrew feature keyed
   `second-wind` doesn't trigger the SRD handler, and that a feature with no summary gets `nil`. The
   golden test covers the description fallback: Magic initiate, Languages and Portent.
4. **Item rows.** Tests cover player order, clearing `equipped_slot`, string ids, `container_id`, and
   containers that are flagged or have contents. Strings are needed because the normalizer only rewrites
   string ids.
5. **Item summaries.** Tests cover container counts, an armor table, a shield, and a weapon table that
   includes the net, which has no damage. They also cover the ring's three resource states and the
   summary, notes, origin, nil fallback chain.
6. **Golden match.** The golden tests normalize both sides and check ids are unique. A wrong
   `container_id` would get a different placeholder, so container references are covered too.

Nothing missing.

## The code

`bin/check-step B6c` passed: scope, frontend, backend (243 Rails tests, RuboCop, Brakeman, Bundler
Audit, seeds) and the size report. Accessibility was skipped because nothing in the frontend changed.

**Tried for real.** I ran `SheetFeatures#feature_groups` and `SheetItems#items` through `bin/rails runner`
for every seeded character. The output matches the handoff's "Tried for real" section line for line.
Brenna has 5 groups and 12 items, Alarra 4 and 12, Thorn 3 and 6, Vesper 4 and 11, Mudge one `Other`
group, and Kethra and Orik nothing. I also tried these in rolled-back transactions:

- A level 1 warlock with Charisma 6 gets "1 temporary hit point after dropping a foe" on the Character
  tab. `SheetActions` gives "1 temporary hit points after dropping a foe" for the same character.
- Kethra with two background rows gets two groups in insertion order. A race row whose origin names Elf
  is labeled with her stored subrace, as the brief says.
- Thorn with no subclass name still gets a `Champion` group, labeled from the origin.
- An SRD quiver with notes reports "Empty", as the brief's container rule says.

No step-made screen or component changed, so there are no Android screenshots or comparison frames.
`docs/sheet-build/comparison/B6c/` doesn't exist.

### should-fix 1: Rule handlers duplicated from `SheetActions::FeatureRules`

Fixed: `FeatureRules` now calls `SheetFeatures#rule_summary` and orders by
`SheetFeatures#display_positions`. A test checks that both tabs say "1 temporary hit point".

`backend/app/services/sheet_features.rb:123-145` and `:159-162` reimplement Dark One's blessing,
Preserve life, Second wind and Sneak attack. `backend/app/services/sheet_actions/feature_rules.rb:30-43`
already does them. Preserve life is copied character for character. Line 85 copies the resource-name
lookup for a subclass owner from `feature_rules.rb:17`.

The copies have already diverged. I reproduced this on Brenna: at warlock 1 and Charisma 6,
`SheetFeatures` says "1 temporary hit point after dropping a foe" and `SheetActions` says "1 temporary
hit points after dropping a foe". The Actions wording was already wrong before this step. But from
here on, any fix or level-table change has to be made in two places, or the Character tab and Actions
will disagree about the same feature.

Collapse it into one class-scaled handler per feature key, called by both services. Actions appends
"N of M left", so its Second wind would keep that suffix on top of the shared "Heal 1d10+N". The
subclass-owner lookup could also be shared. That should remove most of the extra hundred lines.

### should-fix 2: Code that can never run

Correction: the range clause wasn't dead. No SRD weapon reaches it, but a homebrew ranged weapon with
neither ammunition nor thrown does. GPT-6.3 Astra's review of the fixes caught this, so the clause is
back with a homebrew regression test. Fixed: the Sneak attack fallback is gone. Arcane recovery uses
`SheetResources#arcane_recovery_levels`, where the fallback does run, for manual classes.

- `backend/app/services/sheet_items.rb:73-75` adds a range for a ranged weapon that has neither
  ammunition nor thrown. No SRD weapon or magic item matches: I checked the SRD JSON. No test covers it,
  and the brief doesn't ask for it.
- `backend/app/services/sheet_features.rb:157` and `:161` fall back to `(level + 1).div(2)` when the
  level table has no value. `@classes_by_srd_key` only holds rows with an SRD catalog class. Every SRD
  class carries `arcane_recovery_levels` and `sneak_attack.dice_count` at all 20 levels, so the fallback
  only runs when the class is missing, and then it's `nil` anyway. Each line could keep just the
  `class_specific` lookup.

## Allowed paths and the handoff

- Every changed file is inside the brief's allowed paths.
- `backend/config/srd/summaries.yml` only appends `is_container` entries to the end of the `equipment`
  section. `git merge-tree` against `sheet-m1/B6b-spell-summaries`, which adds to `spell`, reports no
  conflict.
- The handoff's "What changed", choices, "Tried for real" and checks all match the diff and what I saw.
  Its "Least confident about" items are real. One is two Rings of spell storing sharing one resource.
  The other is that a resource's `maximum_override` doesn't change the Character tab line. Neither is
  something the fixtures or the brief ask for.

## Differences from the frames

None. The step has no comparison page.

Open must-fix findings: 0
