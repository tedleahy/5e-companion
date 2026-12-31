import type { CharacterSheet, ConditionEffect } from '@/api/character-sheet';
import type { StatusWrite } from '@/api/character-sheet-writes';
import type { WriteFailure } from '@/api/character-writer';
import { ApiError } from '@/api/client';
import { findEnds, writeOutcome } from '@/api/write-outcome';

import { endText } from './end-text';
import { STANDARD_CONDITIONS } from './standard-conditions';

/** What to tell the player about a change that failed, or may have. */
export type FailureText = {
    lead: string;
    detail: string;
    /** Whether the same change can be made again without a chance of making it twice. */
    canRetry: boolean;
};

/**
 * Says what became of a change to status. Only a refusal, or a change that was never sent, is certain
 * not to have been made.
 *
 * @param failure - The change, and why it failed.
 * @param now - The sheet as it is now.
 */
export function describeFailure(failure: WriteFailure, now: CharacterSheet): FailureText {
    const { reason, error, mayBeSaved } = failure;
    const body = failure.body as StatusWrite;
    const before = failure.before ?? now;
    const [subject, change] = changeText(body, before);
    const isUnmade = reason === 'refused' || !mayBeSaved;
    const hasMoved = writeOutcome(body, before, now) === 'moved';
    const isRuledOut = error instanceof ApiError && error.status === 422;

    const verb = isUnmade ? "wasn't" : hasMoved ? 'may already have been' : 'may not have been';
    const why = {
        refused: refusalText(error),
        stale: 'The sheet had changed.',
        unconfirmed: 'The connection dropped.',
        unreachable: "The app couldn't check.",
    }[reason];
    const current = hasMoved ? ` ${currentText(body, now, !isUnmade)}` : '';

    return {
        lead: `${subject} ${verb} ${change}.`,
        detail: why + current,
        canRetry: !hasMoved && !isRuledOut,
    };
}

/** What a change is to, and what it does, as they read on either side of `wasn't`. */
function changeText(body: StatusWrite, before: CharacterSheet): [subject: string, change: string] {
    const name =
        'effect_id' in body
            ? (before.conditions.find(({ effects }) =>
                  effects.some(({ id }) => id === body.effect_id),
              )?.name ?? 'The condition')
            : '';
    switch (body.kind) {
        case 'set_inspiration':
            return ['Inspiration', body.inspiration ? 'added' : 'spent'];
        case 'set_exhaustion':
            return ['Exhaustion', `changed to ${body.level}`];
        case 'add_condition':
            return [STANDARD_CONDITIONS.find(({ key }) => key === body.key)!.name, 'added'];
        case 'add_custom_condition':
            return [body.name, 'added'];
        case 'remove_condition':
            return [name, 'removed'];
        case 'count_down_round':
            return [name, 'counted down'];
        case 'end_concentration':
            return [`Concentration on ${before.concentration?.name ?? 'the spell'}`, 'ended'];
        case 'set_condition_end':
            return [name, `set to ${SET_TO[body.ends.kind] ?? `${body.ends.rounds} rounds`}`];
    }
}

const SET_TO: Partial<Record<ConditionEffect['ends']['kind'], string>> = {
    by_hand: 'end by hand',
    any_rest: 'end on any rest',
    long_rest: 'end on a long rest',
};

/** What the sheet has now, when that's neither what it had before nor what the player asked for. */
function currentText(body: StatusWrite, now: CharacterSheet, mayInclude: boolean): string {
    const including = mayInclude ? ', which may include the change' : '';
    if (body.kind === 'set_exhaustion') return `It's ${now.exhaustion_level} now${including}.`;

    const ends = 'effect_id' in body ? findEnds(now, body.effect_id) : null;
    if (!ends) return "It isn't on the sheet now.";
    return ends.kind === 'rounds'
        ? `There ${ends.rounds === 1 ? 'is' : 'are'} ${endText(ends)} now${including}.`
        : `It lasts ${endText(ends)} now.`;
}

/** Why Rails refused a change. Only a 422 has a sentence for the player. */
function refusalText(error: Error | null): string {
    const status = error instanceof ApiError ? error.status : null;
    if (status === 422) return error!.message;
    return status === 401 ? "You're not signed in." : 'Something went wrong.';
}
