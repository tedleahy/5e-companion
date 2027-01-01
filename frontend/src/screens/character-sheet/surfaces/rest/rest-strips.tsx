import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api/client';
import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';
import type { Rest } from '@/hooks/use-rest';

import { KeepsFocus } from './keeps-focus';
import { describeRestFailure, refusalText } from './rest-failure';
import { describeSheetChanges } from './sheet-changes';

/**
 * What the player has to know before confirming: a rest that failed, a sheet that has changed since they
 * looked, or a preview that couldn't be made.
 *
 * @param props.rest - The rest being planned.
 */
export function RestStrips({ rest }: { rest: Rest }) {
    const { failure, error, sheet, seen, isCurrent } = rest;
    const failed = failure && describeRestFailure(failure, sheet, isCurrent);
    const changes = seen && describeSheetChanges(seen.sheet, sheet);
    const isAdjusted = rest.length === 'short' ? seen?.isCut : seen?.isSplitDropped;

    return (
        <>
            {failed && (
                <Strip
                    lead={failed.lead}
                    detail={failed.detail}
                    {...(failed.mayBeTaken && {
                        action: 'Dismiss',
                        onAction: rest.dismissFailure,
                    })}
                />
            )}
            {!failed && (changes || isAdjusted) && (
                <Strip
                    lead="The sheet changed while this was open."
                    detail={[changes, choicesText(rest), 'Check what changes, then rest.']
                        .filter(Boolean)
                        .join(' ')}
                />
            )}
            {error && (
                <Strip
                    {...(isRefusal(error)
                        ? { lead: "This rest can't be taken.", detail: refusalText(error) }
                        : {
                              lead: "Couldn't work out this rest.",
                              detail: 'Check the connection, then try again.',
                              action: 'Try again',
                              onAction: rest.retry,
                          })}
                />
            )}
        </>
    );
}

/** What became of the player's choices when the sheet changed. Empty when there are none. */
function choicesText({ length, spends, split, ateAndDrank, seen }: Rest): string {
    if (length === 'short') {
        if (seen?.isCut) {
            return 'There were fewer hit dice left than you chose, so the number came down.';
        }
        return spends.length > 0 ? 'Your choices are kept.' : '';
    }
    if (seen?.isSplitDropped) {
        return 'Your split of the hit dice no longer fit, so the largest come back first.';
    }
    return split || ateAndDrank !== null ? 'Your choices are kept.' : '';
}

/** Whether Rails understood the request and said no, so asking again wouldn't help. */
function isRefusal(error: Error) {
    return error instanceof ApiError && [401, 422].includes(error.status);
}

/** A warning strip that screen readers are told of. */
function Strip(props: ComponentProps<typeof WarningStrip>) {
    useAnnouncement(`${props.lead} ${props.detail}`);

    return (
        <KeepsFocus works={props.action !== undefined}>
            <View role="alert">
                <WarningStrip {...props} />
            </View>
        </KeepsFocus>
    );
}
