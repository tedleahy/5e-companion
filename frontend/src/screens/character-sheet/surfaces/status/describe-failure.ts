import { hashKey } from '@tanstack/react-query';

import type { CharacterSheet } from '@/api/character-sheet';
import type { StatusWrite } from '@/api/character-sheet-writes';
import type { WriteFailure } from '@/api/character-writer';
import { ApiError } from '@/api/client';

import { effectsOf, endText, findEffect } from './effects';
import { STANDARD_CONDITIONS } from './standard-conditions';

/** The changes that Status makes. */
type StatusPadWrite = Exclude<
    StatusWrite,
    { kind: 'add_custom_condition' } | { kind: 'count_down_round' }
>;

/** What to tell the player about a change that failed, or may have. */
export type FailureText = {
    lead: string;
    detail: string;
    /** Whether the change can be made again without a chance of making it twice. */
    canRetry: boolean;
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
    const { reason, error, mayBeSaved, before = now } = failure;
    const write = failure.body as StatusPadWrite;
    const { value: was, subject, done } = readChange(write, before);
    const { value, asked } = readChange(write, now);
    if (isSame(value, asked)) return null;

    // Something changed it to neither value, so what's there now may have come after this change.
    const mayBeIncluded = mayBeSaved && !isSame(value, was);
    const doubt = mayBeIncluded ? 'may already have been' : 'may not have been';
    const why = {
        refused: refusalText(error),
        stale: 'The sheet had changed.',
        unconfirmed: 'The connection dropped.',
        unreachable: "The app couldn't check.",
    }[reason];

    return {
        lead: `${subject} ${mayBeSaved ? doubt : "wasn't"} ${done}.`,
        detail: mayBeIncluded ? `${why} What's shown now may include it.` : why,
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
 * @returns Its `value` there and the value `asked` for, then what goes on either side of `wasn't`.
 */
function readChange(write: StatusPadWrite, sheet: CharacterSheet) {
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

/** Why Rails refused a change. Only a 422 has a sentence for the player. */
function refusalText(error: Error | null): string {
    const status = error instanceof ApiError ? error.status : null;
    if (status === 422) return error!.message;
    return status === 401 ? "You're not signed in." : 'Something went wrong.';
}
