## Questions for you

None.

## Review summary

Checked the plan, unchanged brief, tests, diff, seven seeded characters and 319 SRD spells. `bin/check-step B6b` passed. Two must-fix findings and one should-fix finding.

- **must-fix** — `backend/app/services/sheet_spell_roll.rb:52` assigns one damage type to both rolls for Ice storm, Flame strike and Meteor swarm. Players applying resistance would use the wrong type for half of Meteor swarm.
- **must-fix** — `backend/app/services/sheet_spell_roll.rb:122` only resolves a trailing `+MOD`. Homebrew spells can display literal `MOD` even with a known casting modifier.
- **should-fix** — `backend/test/services/sheet_spells_test.rb:255-286` repeats the same grant setup five times and destroys records the test transaction already cleans up. Use a small table of paths.

## Brief and coverage

The brief tracks B6b, the spell order and summary rules, the fixture handlers and the ring limitation in Gap 3. No later edits or decisions needing the plan owner. The tests exercise all seven numbered requirements, including normalized references across all four fixtures. The two failures below escape the current damage examples.

## Findings

1. **must-fix** — Reproduced on Alarra with the imported spells at base level. `SheetSpellRoll#damage_summary` combines the whole dice string with the sole structured type. The descriptions in `srd-json-files/5e-SRD-Spells.json` give the actual split.

   | Spell | Actual | Expected |
   | --- | --- | --- |
   | Ice storm | 2d8+4d6 bludgeoning | 2d8 bludgeoning + 4d6 cold |
   | Flame strike | 4d6+4d6 fire | 4d6 fire + 4d6 radiant |
   | Meteor swarm | 20d6+20d6 fire | 20d6 fire + 20d6 bludgeoning |

   Use SRD-only summary rules and test these base cases and upcasts. Ice storm increases bludgeoning. Flame strike lets the caster choose which type gets the extra dice, so keep that choice visible.

2. **must-fix** — Reproduced with level-one homebrew catalog spells on Alarra's Cleric path. Slot expressions `1d8 + MOD + 2` and `MOD` produced `1d8+MOD+2 fire` and `MOD fire` instead of `1d8+6 fire` and `4 fire`. Lines 120-135 skip both substitution and the missing-ability check unless the expression ends in `+MOD`. Resolve additive MOD terms wherever they occur and omit unresolved rolls. Cover damage and healing with and without a casting ability.

3. **should-fix** — At the test lines above, fetch Cure wounds once and iterate over level, origin and source details to create the extra paths. Drop the five local grant variables and the explicit destruction. The remaining assertions use Brenna, so Alarra's grants can stay until rollback.

## Verification and scope

The handoff matches the diff and flags the imported mixed damage issue. All seven files are allowed. Only the spell section of `summaries.yml` changed, leaving B6c's sections untouched. No UI changes or comparison directory, so no Android or frame comparisons applied.

The runner returned 22 spells for Alarra, 13 for Brenna, 18 for Vesper and none for the other four. In rolled-back transactions I verified evil Spirit guardians, Pact Magic Missile and Burning Hands, concentration on the ring path, and all 319 SRD rows. Frontend passed 959 tests and backend passed 238 tests with 1,493 assertions. Scope passed and accessibility was skipped because the frontend was unchanged.

Open must-fix findings: 2
