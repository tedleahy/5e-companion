import { activeCondition } from '@/test-utils/active-condition';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

import type { CharacterSheet, EndChoice } from './character-sheet';
import { writeOutcome, type ValueWrite } from './write-outcome';

const BRENNA = loadSheetFixture('brenna');
const sheet = (changes: Partial<CharacterSheet>): CharacterSheet => ({ ...BRENNA, ...changes });

const poisoned = (ends: EndChoice, source: 'player' | 'other' = 'player') => {
    const condition = activeCondition('poisoned', 'Poisoned');
    return { ...condition, effects: [{ ...condition.effects[0], source, ends }] };
};
const rounds = (count: number) =>
    sheet({ conditions: [poisoned({ kind: 'rounds', rounds: count })] });
const HEALTHY = sheet({ conditions: [] });
const BY_HAND = sheet({ conditions: [poisoned({ kind: 'by_hand', rounds: null })] });
const effect_id = 'effect-poisoned';
const lock_version = 0;

const setRounds: ValueWrite = {
    lock_version,
    kind: 'set_condition_end',
    effect_id,
    ends: { kind: 'rounds', rounds: 3 },
};
const countDown: ValueWrite = { lock_version, kind: 'count_down_round', effect_id };
const remove: ValueWrite = { lock_version, kind: 'remove_condition', effect_id };
const add: ValueWrite = {
    lock_version,
    kind: 'add_condition',
    key: 'poisoned',
    ends: { kind: 'by_hand', rounds: null },
};
const setExhaustion: ValueWrite = { lock_version, kind: 'set_exhaustion', level: 2 };
const tired = (exhaustion_level: number) => sheet({ exhaustion_level });

it.each<[string, ValueWrite, CharacterSheet, CharacterSheet, string]>([
    ['the level asked for', setExhaustion, tired(1), tired(2), 'made'],
    ['the old level', setExhaustion, tired(1), tired(1), 'unmade'],
    ['another level', setExhaustion, tired(1), tired(3), 'moved'],
    ['the rounds asked for', setRounds, rounds(2), rounds(3), 'made'],
    ['the old rounds', setRounds, rounds(2), rounds(2), 'unmade'],
    ['other rounds', setRounds, rounds(2), rounds(1), 'moved'],
    ['no effect to change', setRounds, rounds(2), HEALTHY, 'moved'],
    ['a round less', countDown, rounds(3), rounds(2), 'made'],
    ['the round still there', countDown, rounds(3), rounds(3), 'unmade'],
    ['two rounds less', countDown, rounds(3), rounds(1), 'moved'],
    ['no effect after its last round', countDown, rounds(1), HEALTHY, 'made'],
    ['no effect before its last round', countDown, rounds(3), HEALTHY, 'moved'],
    ['no effect to remove', remove, BY_HAND, HEALTHY, 'made'],
    ['the effect, on other rounds', remove, rounds(3), rounds(2), 'unmade'],
    ['the condition', add, HEALTHY, BY_HAND, 'made'],
    ['no condition', add, HEALTHY, HEALTHY, 'unmade'],
    [
        'the condition from something else',
        add,
        HEALTHY,
        sheet({ conditions: [poisoned({ kind: 'long_rest', rounds: null }, 'other')] }),
        'unmade',
    ],
    [
        'the custom condition',
        { ...add, kind: 'add_custom_condition', name: ' Poisoned ' } as ValueWrite,
        HEALTHY,
        BY_HAND,
        'made',
    ],
    [
        'no inspiration',
        { lock_version, kind: 'set_inspiration', inspiration: false },
        sheet({ inspiration: true }),
        sheet({ inspiration: false }),
        'made',
    ],
    [
        'another spell',
        { lock_version, kind: 'end_concentration', effect_id: 'brenna-effect-hex' },
        BRENNA,
        sheet({ concentration: { ...BRENNA.concentration!, effect_id: 'other' } }),
        'made',
    ],
])('finds %s', (_what, write, before, now, outcome) => {
    expect(writeOutcome(write, before, now)).toBe(outcome);
});
