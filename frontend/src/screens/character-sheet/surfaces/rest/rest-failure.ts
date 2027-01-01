import type { CharacterSheet } from '@/api/character-sheet';
import type { WriteFailure } from '@/api/character-writer';
import { ApiError } from '@/api/client';

/** What to tell the player about a rest that failed. */
type FailureText = {
    lead: string;
    detail: string;
    /** Whether the sheet may have the rest in it already, so that another could spend dice twice. */
    mayBeTaken: boolean;
};

/**
 * Says what became of a rest that wasn't saved, or may not have been.
 *
 * @param failure - The failure, whose `body` has the version the rest was sent for.
 * @param sheet - The character now.
 * @param isChecked - Whether Rails has previewed a rest from this same sheet since.
 */
export function describeRestFailure(
    { reason, error, body }: WriteFailure,
    sheet: CharacterSheet,
    isChecked: boolean,
): FailureText {
    const notTaken = "The rest wasn't taken.";
    if (reason === 'refused') {
        return { lead: notTaken, detail: refusalText(error!), mayBeTaken: false };
    }
    // The app already knew of a newer sheet, so it sent nothing.
    if (error === null) {
        const detail = 'The sheet changed first. Check what changes, then rest.';
        return { lead: notTaken, detail, mayBeTaken: false };
    }

    const cause = reason === 'stale' ? 'The sheet had changed.' : 'The connection dropped.';
    if (sheet.lock_version > body.lock_version) {
        return {
            lead: 'The rest may already have been taken.',
            detail: `${cause} This is what the sheet has now, so check it before resting again.`,
            mayBeTaken: true,
        };
    }
    return reason === 'unreachable' && !isChecked
        ? {
              lead: 'The rest may have been taken.',
              detail: "The connection dropped, and the app couldn't check.",
              mayBeTaken: false,
          }
        : {
              lead: "The rest doesn't seem to have been taken.",
              detail: 'The connection dropped, but the sheet is the same as before.',
              mayBeTaken: false,
          };
}

/** Why Rails refused. Only a 422 has a sentence for the player. */
export function refusalText(error: Error): string {
    const status = error instanceof ApiError ? error.status : null;
    if (status === 422) return error.message;
    return status === 401 ? "You're not signed in." : 'Something went wrong.';
}
