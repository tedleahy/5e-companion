import type { CharacterSheet } from '@/api/character-sheet';
import type { WriteFailure } from '@/api/character-writer';

import { failureReason } from '../hit-points-failure';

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
    failure: WriteFailure,
    sheet: CharacterSheet,
    isChecked: boolean,
): FailureText {
    const { reason, error, body, mayBeSaved } = failure;
    const isMoved = sheet.lock_version > body.lock_version;
    const notTaken = "The rest wasn't taken.";
    if (reason === 'refused') {
        return { lead: notTaken, detail: failureReason(failure), mayBeTaken: false };
    }
    // The app already knew of a newer sheet, so it sent nothing.
    if (error === null) {
        const detail = 'The sheet changed first. Check what changes, then rest.';
        return { lead: notTaken, detail, mayBeTaken: false };
    }

    if (reason === 'unreachable' && !isMoved && !isChecked && mayBeSaved !== false) {
        const detail = `The connection dropped. ${failureReason(failure)}`;
        return { lead: 'The rest may have been taken.', detail, mayBeTaken: false };
    }
    // The sheet has been fetched by now, so that it couldn't be at first no longer matters.
    const why = failureReason(reason === 'stale' ? failure : { ...failure, reason: 'unconfirmed' });
    if (mayBeSaved === false) return { lead: notTaken, detail: why, mayBeTaken: false };
    return isMoved
        ? {
              lead: 'The rest may already have been taken.',
              detail: `${why} This is what the sheet has now, so check it before resting again.`,
              mayBeTaken: true,
          }
        : {
              lead: "The rest doesn't seem to have been taken.",
              detail: `${why} The sheet is the same as before.`,
              mayBeTaken: false,
          };
}
