import { useEffect } from 'react';
import { View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { HitPointsWrite } from '@/api/character-sheet-writes';
import type { WriteFailure } from '@/api/character-writer';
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
 * What became of the last change to a character's hit points, if it failed.
 *
 * @param sheet - The character, whose sheet is in the query cache.
 * @returns Null when there's nothing to say.
 */
export function useHitPointFailure(sheet: CharacterSheet): FailureText | null {
    const [{ failures }, writer] = useCharacterWriter(sheet.id);
    const failure = failures.hit_points;
    const text = failure ? describeFailure(failure, sheet) : null;

    // The sheet shows that it was saved after all. Forget it, or a later change would bring it back.
    const isSettled = failure !== undefined && text === null;
    useEffect(() => {
        if (isSettled) writer.dismissFailure('hit_points');
    }, [isSettled, writer]);

    return text;
}

/** Says what became of a failed change, by comparing the sheet from before it with the sheet now. */
function describeFailure(failure: WriteFailure, sheet: CharacterSheet): FailureText | null {
    const { mayBeSaved, before } = failure;
    const { kind, amount } = failure.body as HitPointsWrite;
    const now = sheet.hit_points;
    const was = before?.hit_points;
    const sameCurrent = was?.current === now.current;
    // The doubt can be about earlier damage or healing as well, which would have changed the current.
    if (mayBeSaved && kind === 'set_temporary' && now.temporary === amount && sameCurrent)
        return null;

    const [subject, wasNot, done] = {
        damage: [`${amount} damage`, "wasn't", 'applied'],
        heal: [`${amount} healing`, "wasn't", 'applied'],
        set_temporary: amount
            ? [temporaryText(amount), "weren't", 'set']
            : ['Temporary hit points', "weren't", 'cleared'],
    }[kind];
    const has = `${firstName(sheet.name)} has ${hitPointsText(sheet)} now`;

    if (!mayBeSaved) {
        const detail = `${failureReason(failure)}${failure.reason === 'stale' ? ` ${has}.` : ''}`;
        return { lead: `${subject} ${wasNot} ${done}.`, detail, mayBeIncluded: false };
    }

    const mayBeIncluded = !sameCurrent || was?.temporary !== now.temporary;
    return {
        lead: `${subject} may ${mayBeIncluded ? 'already' : 'not'} be ${done}.`,
        detail: `${failureReason(failure)}${mayBeIncluded ? ` ${has}, which may include the change.` : ''}`,
        mayBeIncluded,
    };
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

type FailureStripProps = {
    lead: string;
    detail: string;
    action?: string;
    onAction?: () => void;
    warningId?: string;
    inBlock?: boolean;
};

/** A failed change as a warning strip that screen readers are told of. */
export function FailureStrip(props: FailureStripProps) {
    useAnnouncement(`${props.lead} ${props.detail}`);

    return (
        <View role="alert">
            <WarningStrip {...props} />
        </View>
    );
}
