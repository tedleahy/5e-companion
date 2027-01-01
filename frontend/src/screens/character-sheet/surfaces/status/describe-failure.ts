import { hashKey } from '@tanstack/react-query';

import type { CharacterSheet } from '@/api/character-sheet';
import type { StatusWrite } from '@/api/character-sheet-writes';
import type { WriteFailure } from '@/api/character-writer';
import { ApiError } from '@/api/client';

import { failureReason } from '../hit-points-failure';

import { customEffects, effectsOf, endText, findEffect } from './effects';
import { STANDARD_CONDITIONS } from './standard-conditions';

/** The changes that Status makes. */
type StatusPadWrite = Exclude<StatusWrite, { kind: 'count_down_round' }>;

/** What to tell the player about a change that failed, or may have. */
export type FailureText = {
    lead: string;
    detail: string;
    /** Whether the change can be made again without a chance of making it twice. */
    canRetry: boolean;
    /** Whether the sheet may have the change already, so making it again could double it. */
    mayBeIncluded: boolean;
    /** The condition it's about, if it's about one. */
    conditionKey?: string;
};

/**
 * Says what became of a change to status.
 *
 * @param failure - The change, why it failed, and the sheet from before it.
 * @param now - The sheet as it is now.
 * @returns Null when the sheet has what the player asked for, so there's nothing to say.
 */
export function describeFailure(failure: WriteFailure, now: CharacterSheet): FailureText | null {
    const { error, mayBeSaved, before = now } = failure;
    const write = failure.body as StatusPadWrite;
    const { value: was, subject, done } = readChange(write, before);
    const {
        value,
        asked,
        shown = "What's shown now may include it.",
    } = readChange(write, now, before);
    if (isSame(value, asked)) return null;

    // Something changed it to neither value, so what's there now may have come after this change.
    const mayBeIncluded = mayBeSaved === true && !isSame(value, was);
    const doubt = mayBeIncluded ? 'may already have been' : 'may not have been';
    const why = failureReason(failure);

    return {
        lead: `${subject} ${mayBeSaved ? doubt : "wasn't"} ${done}.`,
        detail: mayBeIncluded ? `${why} ${shown}` : why,
        mayBeIncluded,
        canRetry: !mayBeIncluded && !(error instanceof ApiError && error.status === 422),
        conditionKey:
            write.kind === 'add_condition'
                ? write.key
                : 'effect_id' in write
                  ? findEffect(before, write.effect_id)?.key
                  : undefined,
    };
}

/**
 * Reads the one thing a change is to on a sheet.
 *
 * @param write - The change.
 * @param sheet - The sheet to read.
 * @param before - The sheet from before the change, to tell a new custom condition from one that the player
 *   already had. Defaults to `sheet`.
 * @returns Its `value` there and the value `asked` for, then what goes on either side of `wasn't`. `shown`
 *   says what the sheet has, where that isn't beside the warning.
 */
function readChange(
    write: StatusPadWrite,
    sheet: CharacterSheet,
    before = sheet,
): { value: unknown; asked: unknown; subject?: string; done: string; shown?: string } {
    switch (write.kind) {
        case 'set_inspiration':
            return {
                value: sheet.inspiration,
                asked: write.inspiration,
                subject: 'Inspiration',
                done: write.inspiration ? 'added' : 'spent',
            };
        case 'set_exhaustion':
            return {
                value: sheet.exhaustion_level,
                asked: write.level,
                subject: 'Exhaustion',
                done: `changed to ${write.level}`,
            };
        case 'add_condition':
            return {
                value: effectsOf(sheet, write.key).some(({ source }) => source === 'player'),
                asked: true,
                subject: STANDARD_CONDITIONS.find(({ key }) => key === write.key)!.name,
                done: 'added',
            };
        case 'add_custom_condition': {
            const had = customEffects(before, write.name).map(({ id }) => id);
            const added = customEffects(sheet, write.name).filter(({ id }) => !had.includes(id));
            return {
                value: added.map(({ ends }) => ends),
                asked: [write.ends],
                subject: write.name,
                done: 'added',
                shown:
                    added.length > 0
                        ? `Status now has one that lasts ${endText(added[0].ends)}, which may be it.`
                        : undefined,
            };
        }
        case 'end_concentration':
            return {
                value: sheet.concentration?.effect_id === write.effect_id,
                asked: false,
                subject: `Concentration on ${sheet.concentration?.name}`,
                done: 'ended',
            };
        default: {
            const { name, effect } = findEffect(sheet, write.effect_id) ?? {};
            return write.kind === 'remove_condition'
                ? { value: Boolean(effect), asked: false, subject: name, done: 'removed' }
                : {
                      value: effect?.ends,
                      asked: write.ends,
                      subject: name,
                      done: `set to last ${endText(write.ends)}`,
                  };
        }
    }
}

function isSame(one: unknown, other: unknown) {
    return hashKey([one]) === hashKey([other]);
}
