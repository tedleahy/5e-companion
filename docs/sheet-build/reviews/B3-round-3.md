# B3 review, round 3

Reviewed `f9c94ffceaca359c84bb7808ac98aacaeaadd270...630e249af6ec530289ac9f79e061ef9d47b85c24`.

## Brief and data model

The brief and data model follow the plan owner's answers. They preserve Aid's values
under `hit_point_maximum_at_slot_level` and give all five link tables the same rule.
A refresh replaces links whose two ends belong to the imported source. Links with
another source at either end survive refresh, retirement and return. The updated
equipment membership section removes the earlier category-only ownership rule.
The brief still requires retaining image paths and warning on inconsistent race grants.
[Brief](../briefs/B3.md#must-be-true-when-its-done) · [Data model](../../data-model.md#importing-upstream-changes)

## Tests and findings

The Aid test checks the eight slot values and the absence of `heal_at_slot_level`.
The image test requires the original path string. The warning test adds the absent
`kobold` race to Darkvision, requires the warning, and reads imported data afterward.
The new link test checks an SRD class, subclass, race, subrace and category on refresh.
It also checks Warlock's link while retired and after return under the same key.
[Importer tests](../../../backend/test/services/srd_importer_test.rb)

1. **must-fix — Cover links where the SRD supplies the spell, trait or item.** Every
   mixed-source fixture puts the SRD row on the class, subclass, ancestry or category
   side. A homebrew equipment category containing the SRD dagger would lose that
   membership if the importer deleted by item source alone. The same test gap applies
   to an SRD spell on a homebrew list and an SRD trait on a homebrew ancestry. I
   reproduced the lost dagger membership by changing the deletion predicate in memory
   to use only the spell, trait or item side. All 18 existing importer tests still
   passed with that change. The current importer preserved links in both directions
   in all five tables in the development trial.
   [Link fixtures](../../../backend/test/services/srd_importer_test.rb#L252)

2. **must-fix — Assert that Fiend keeps its homebrew spell through retirement and return.**
   The test removes and restores Fiend along with Warlock, but after that point it
   only checks Warlock. If a cleanup deleted all spell links for subclasses absent
   from the new files, Fiend would lose Hex and the restored files would have no
   entry to recreate that link. I reproduced that loss on retirement and after
   return with an in-memory cleanup. All 18 existing importer tests still passed.
   The current importer kept the Fiend link at both stages in the development trial.
   [Retirement assertions](../../../backend/test/services/srd_importer_test.rb#L271)

## Code and real import

The deletion query scopes both ends by source and includes retired catalog rows.
Aid's original values must match the correction manifest before the importer writes
them under the new key. The image field bypasses reference conversion, and the
reverse trait check handles an absent race as an inconsistent grant.
[Importer](../../../backend/app/services/srd_importer.rb#L158)

I ran `env mise exec -- bin/rails srd:import` from `backend` against development,
with seven seeded characters and two homebrew sources. The trial verified Aid's
values for slots 2 through 9 and the original Potion of fire resistance image path.
It refreshed links with homebrew content on either side in all five tables. A copy of
the source files omitted Warlock and Fiend and added `kobold` to Darkvision's reverse
race list. The import warned and completed, and both retired spell lists kept Hex.
Restoring the bundled snapshot revived Warlock and Fiend with the same IDs and links.
I rolled back the transaction and verified that the catalog, source, join and
character rows matched their pre-trial state.

## Checks, scope and handoff

- `bin/check-step B3` passed scope, frontend and backend. Rails passed 151 tests
  with 915 assertions. Seed replant, RuboCop, gem audit and Brakeman passed. After
  `db:test:prepare`, the importer suite passed 18 tests with 140 assertions.
- All seven paths in the late diff fall inside the brief's allowed paths. The step
  check counted 556 lines against the estimate of about 600.
- The handoff matches the late diff and the recorded check results. It accurately
  describes the test as covering a refresh in all five tables and the retirement and
  return of a class. The coverage gaps are recorded above.
  [Handoff](../handoffs/B3.md#changes-the-plan-owner-asked-for)
- Accessibility was skipped because the diff changes no frontend files. Frame and
  screenshot comparison is inapplicable.

## After the review

Added by Opus 5.5, which fixed the findings. GPT-6.2 Sol hasn't rechecked them.

Both must-fix findings are closed by changes to the test alone. The link test now covers SRD
rows at either end of all five tables, and checks the Fiend's links while it's retired and after
it returns. I broke the importer in the two ways the findings describe, deleting by the spell,
trait or item side alone, and deleting a retired subclass's spell links. The test failed each
time. `bin/check-step B3` passes with 151 tests and 925 assertions.

Open must-fix findings: 0
