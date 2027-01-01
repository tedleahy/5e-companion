import type { ComponentProps } from 'react';
import { View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { HitPointsWrite } from '@/api/character-sheet-writes';
import type { WriteFailure } from '@/api/character-writer';
import { sameApartFromVersion } from '@/api/characters';
import { ApiError } from '@/api/client';
import { firstName } from '@/characters/display';
import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';
import { useCharacterWriter } from '@/hooks/use-character-writer';

import { hitPointsText, temporaryText } from './hit-points-preview';

/** What to say about a change to hit points that wasn't saved, or may not have been. */
type FailureText = {
    lead: string;
    detail: string;
    /** Whether the hit points on the sheet may include the change, so making it again could double it. */
    mayBeIncluded: boolean;
};

/**
 * What became of the last changes to a character's hit points, if one failed.
 *
 * @param sheet - The character, whose sheet is in the query cache.
 * @returns Null when there's nothing to say.
 */
export function useHitPointFailure(sheet: CharacterSheet): FailureText | null {
    const [{ failures }] = useCharacterWriter(sheet.id);
    return failures.hit_points ? describeFailure(failures.hit_points, sheet) : null;
}

/** Says what became of a failed change, by comparing the sheet from before it with the sheet now. */
function describeFailure(failure: WriteFailure, sheet: CharacterSheet): FailureText {
    const body = failure.body as HitPointsWrite;
    const lost = failure.lost as HitPointsWrite[];
    const reason = failureReason(failure);
    const has = `${firstName(sheet.name)} has ${hitPointsText(sheet)} now`;

    if (lost.length === 0) {
        const { subject, verb, done } = describeChange(body);
        const detail = failure.reason === 'stale' ? `${reason} ${has}.` : reason;
        return { lead: `${subject} ${verb} ${done}.`, detail, mayBeIncluded: false };
    }

    const was = failure.before?.hit_points;
    const { current, temporary } = sheet.hit_points;
    const mayBeIncluded = was?.current !== current || was.temporary !== temporary;
    const may = `may ${mayBeIncluded ? 'already' : 'not'} be`;
    const changes = lost.map(describeChange);
    const [{ subject, done }] = changes;
    const { subject: unsent, verb } = describeChange(body);
    const isOne = lost.length === 1;

    return {
        lead: isOne
            ? `${subject} ${may} ${done}.`
            : `Some of these ${may} saved: ${changes.map((change) => change.subject).join(', ')}.`,
        detail: [
            reason,
            mayBeIncluded && `${has}${isOne ? ', which may include the change' : ''}.`,
            !lost.some((change) => sameApartFromVersion(change, body)) && `${unsent} ${verb} sent.`,
        ]
            .filter(Boolean)
            .join(' '),
        mayBeIncluded,
    };
}

/** The words for a change, as in `7 damage` `wasn't` `applied`. */
function describeChange({ kind, amount }: HitPointsWrite) {
    if (kind !== 'set_temporary') {
        const subject = `${amount} ${kind === 'damage' ? 'damage' : 'healing'}`;
        return { subject, verb: "wasn't", done: 'applied' };
    }
    return amount
        ? { subject: temporaryText(amount), verb: "weren't", done: 'set' }
        : { subject: 'Temporary hit points', verb: "weren't", done: 'cleared' };
}

/** Why a change wasn't saved, or may not have been. Only a 422 has a sentence for the player. */
export function failureReason({ reason, error }: WriteFailure): string {
    if (reason === 'stale') return 'The sheet had changed.';
    if (reason === 'unconfirmed') return 'The connection dropped.';
    if (reason === 'unreachable') return "The app couldn't check.";

    const status = error instanceof ApiError ? error.status : null;
    if (status === 422) return error!.message;
    return status === 401 ? "You're not signed in." : 'Something went wrong.';
}

/** A failed change as a warning strip that screen readers are told of. */
export function FailureStrip(props: ComponentProps<typeof WarningStrip>) {
    useAnnouncement(`${props.lead} ${props.detail}`);

    return (
        <View role="alert">
            <WarningStrip {...props} />
        </View>
    );
}
