import { hashKey } from '@tanstack/react-query';

import type { CharacterSheet, EndChoice } from './character-sheet';
import type { ResourceWrite, StatusWrite } from './character-sheet-writes';

/** A change to something that has one value on the sheet, so the sheet can show what became of it. */
export type ValueWrite = ResourceWrite | StatusWrite;

/**
 * What a sheet shows of a change that may or may not have been saved.
 *
 * - `made`: it has what the change asked for.
 * - `unmade`: it's as it was before.
 * - `moved`: it has something else, which may or may not come after the change.
 */
export type WriteOutcome = 'made' | 'unmade' | 'moved';

/**
 * Looks for a change on a sheet fetched after it.
 *
 * @param write - The change.
 * @param before - The sheet that the player changed.
 * @param now - The newer sheet.
 * @param resourceId - The counter, for a change to one.
 */
export function writeOutcome(
    write: ValueWrite,
    before: CharacterSheet,
    now: CharacterSheet,
    resourceId?: string,
): WriteOutcome {
    const was = currentValue(write, before, resourceId);
    const is = hashKey([currentValue(write, now, resourceId)]);
    if (is === hashKey([valueAfter(write, was)])) return 'made';
    return is === hashKey([was]) ? 'unmade' : 'moved';
}

/** When an effect ends, or null once it isn't on the sheet. */
export function findEnds({ conditions }: CharacterSheet, effectId: string) {
    const effects = conditions.flatMap((condition) => condition.effects);
    return effects.find(({ id }) => id === effectId)?.ends ?? null;
}

type Value = number | boolean | null | ReturnType<typeof findEnds>;

/** The one value on a sheet that a change is to. */
function currentValue(write: ValueWrite, sheet: CharacterSheet, resourceId?: string): Value {
    if ('current' in write) {
        return sheet.resources.find(({ id }) => id === resourceId)?.current ?? null;
    }
    switch (write.kind) {
        case 'set_inspiration':
            return sheet.inspiration;
        case 'set_exhaustion':
            return sheet.exhaustion_level;
        case 'add_condition':
        case 'add_custom_condition':
            // A new effect has no id to look for, so this counts the ones the player has added.
            return sheet.conditions
                .filter((one) =>
                    write.kind === 'add_condition'
                        ? one.key === write.key
                        : one.name === write.name.trim(),
                )
                .flatMap(({ effects }) => effects)
                .filter(({ source }) => source === 'player').length;
        case 'end_concentration':
            return sheet.concentration?.effect_id === write.effect_id;
        case 'remove_condition':
            return findEnds(sheet, write.effect_id) !== null;
        default:
            return findEnds(sheet, write.effect_id);
    }
}

/** What a change makes of the value it found. */
function valueAfter(write: ValueWrite, was: Value): Value {
    if ('current' in write) return write.current;
    switch (write.kind) {
        case 'set_inspiration':
            return write.inspiration;
        case 'set_exhaustion':
            return write.level;
        case 'add_condition':
        case 'add_custom_condition':
            return (was as number) + 1;
        case 'end_concentration':
        case 'remove_condition':
            return false;
        case 'set_condition_end':
            return write.ends;
        case 'count_down_round': {
            const { rounds } = was as EndChoice;
            return rounds === null || rounds === 1 ? null : { kind: 'rounds', rounds: rounds - 1 };
        }
    }
}
