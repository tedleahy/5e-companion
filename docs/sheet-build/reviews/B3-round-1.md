# B3 review, round 1

Reviewed `0f600625b496521d7f794b4df9686e76a2bbe1cb` against `feature/sheet-m1`.

## Brief against the plan

I read the brief against the plan's B3 entry, the milestone 1 scope, the name casing decision, gaps 6, 9 and 10, the attack table, actions and summaries rules, and data-model.md's catalog and importing sections. The brief has the full step: eleven catalogs, five membership tables, namespaced references, monk removal, sentence casing with the ATTRIBUTION.md note, the correction manifest, the summary manifest with the five continuing attacks, atomic refresh with retirement, and the failure and warning lists. Backgrounds, conditions and monsters are left out, as the plan says. Its two open choices fill gaps the plan left: a Rails task with a fixed source UUID and a hashed revision, and action types kept in the manifest because B2 has no column for them. Neither needed the plan owner. The brief hasn't changed since its first commit, and the Implementer and Reviewer lines are taken as given.

I found nothing missing or wrong in the brief.

## Tests against the brief

Each of the eight lines has tests in `srd_importer_test.rb`. Counts, promoted fields, progression, forward parent references (with Traits and Features reversed), alternative Land grants, trait order, overlapping categories, both equipment namespaces, monk removal, the Land and Twinned corrections, the four spell corrections plus Dream and Control water, the five continuing attacks, null summaries, locking, retained ids, rule and link replacement, retiring once, revival, other sources, saved names, rollback after a cycle, malformed inputs, stale corrections and all five warnings are covered. Line 4's casing test checks Hadar, Deep Speech, colons and `ft.`, but not proper-noun words used as ordinary words. Finding 1 needs that test.

## Code and real-app findings

1. **must-fix. Language names in the proper-noun list capitalize ordinary words (line 4).** `PROPER_NAMES` matches language names as whole words in every catalog. Where the word is not the language, the name comes out wrong. I ran `bin/rails srd:import` against the development database and listed names with capitals after the first letter. Wrong ones:
   - Race `half-orc`: "Half-Orc" (should be "Half-orc")
   - Subrace `lightfoot-halfling`: "Lightfoot Halfling"
   - Spell `conjure-celestial`: "Conjure Celestial"
   - Equipment `equipment/clothes-common`: "Clothes, Common"
   - All 14 belts and potions of giant strength, such as "Belt of hill Giant strength" and "Potion of Giant strength"

   No row in another catalog uses a language name to mean the language. The only multi-word language is Deep Speech, so the language entries have no effect except these mistakes. Restrict language names to Language rows and language references, or match only the whole name. Add a test with one of these rows. Reproduced. [Proper-noun list](../../../backend/app/services/srd_importer.rb#L44)

2. **should-fix. An image path under `/api/2014/` becomes a fake equipment reference (line 3).** `normalize` treats any string starting with `/api/2014/` as a reference. `magic-items/potion-of-resistance-fire` is the one item whose source image is `/api/2014/magic-items/potion-of-resistance-fire.png` instead of `/api/images/…`. After import, its `data["image"]` is `{"content_type":"equipment","external_key":"magic-items/potion-of-resistance-fire.png",…}`. That reference points to no row, and the image path is lost. Its sister items keep their paths. The test that no data contains `/api/2014/` passes because the path was converted. Leave `image` out of reference conversion. Reproduced. [normalize](../../../backend/app/services/srd_importer.rb#L105)

3. **should-fix. A trait whose reverse `races` list names a missing race aborts the import.** The inconsistent-grant warning calls `@files["Races"].fetch` for each entry in `trait.races`. data-model.md says to import from the grant side only and to warn about inconsistencies. I added a `kobold` race reference to `darkvision.races` in a copy of the files and ran `SrdImporter.new(dir).call`. It raised `KeyError: key not found: "kobold"` and rolled back, even though the list is ignored otherwise. Skip or warn on unknown races. Reproduced. [Trait warning](../../../backend/app/services/srd_importer.rb#L235)

4. **question. Should Aid keep its hit point maximum values?** The correction removes `heal_at_slot_level` from Aid, so the formula no longer reads it as healing. That also drops the only structured record of the increase (+5 per slot level above 2nd, from 5 to 40). The fixture's "Action, 30 ft, 8 hours" works either way. Moving it under its own key would let a later Aid line say "+5 hit point maximum" without parsing text. The plan only says the formula must read the right thing. [Correction](../../../backend/config/srd/corrections.yml#L34)

5. **question. Should another source's spell on an official class list survive a reimport?** `replace` deletes every ClassSpells and SubclassSpells row whose class or subclass belongs to the SRD source, then inserts the SRD's links. A ClassSpells row joining a homebrew spell, such as the demo user's Hex, to the SRD Warlock would be deleted on the next `srd:import`. This follows data-model.md's rule that category memberships belong to the category's source. It conflicts with "leave other sources alone" if B4 or the homebrew editor ever links homebrew spells to official lists. I didn't reproduce it, because nothing creates such a link yet. [replace](../../../backend/app/services/srd_importer.rb#L159)

### Tried for real

I ran `bin/rails srd:import` twice against the development database with the seeded characters and both homebrew sources. Each run took about 1.5 seconds and printed no warnings. Fireball kept id 122, the character names didn't change, nothing was retired, and the counts matched the handoff: 778 class spells and the corrected Spirit guardians (Wisdom save, half on success, 3d8 to 9d8). Every reference in imported data has a non-null `external_key`. All but the image in finding 2 resolve to a row when they name an imported catalog. I checked the summary manifest against the four fixtures. Every static feature, trait, item and attack line for an SRD row is there, and each feature in the fixtures' Actions has the right action type: Devil's sight, Dark One's blessing, Turn undead, Preserve life, Disciple of life, Action surge, Second wind, Cunning action and Sneak attack. Lines that depend on the character are correctly left to the handlers, such as Channel divinity, Destroy undead, Arcane recovery and Expertise. Divination and Portent aren't in the SRD.

## Checks, scope and handoff

- `bin/check-step B3` passed: scope, frontend, backend (149 tests, 895 assertions), seed replant, RuboCop, gem audit and Brakeman. Accessibility was skipped because no frontend files changed.
- Every changed path is inside the brief's allowed list. The check counted 549 lines against the estimate of about 600.
- The handoff matches the diff: the task and `SrdImporter.new.call`, the fixed UUID and SHA-256 revision, action types in `SrdImporter::SUMMARIES`, `magic-items/potion-of-healing-common`, deduplicated repeated memberships and the fallback to the `other` category. I reproduced its counts and id stability. It doesn't mention the casing mistakes in finding 1.
- No screen or component changed, so no Android screenshots apply.

## Differences from the frames

`docs/sheet-build/comparison/B3/` doesn't exist and the step changes no frames, so there is nothing to compare.

Open must-fix findings: 1
