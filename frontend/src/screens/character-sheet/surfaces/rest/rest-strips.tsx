import type { ComponentProps } from 'react';

import { ApiError } from '@/api/client';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { isRolled, type Rest } from '@/hooks/use-rest';

import { failureReason, FailureStrip } from '../hit-points-failure';

import { describeRestFailure } from './rest-failure';
import { describeSheetChanges } from './sheet-changes';

/**
 * What the player has to know before confirming: a rest that failed, a sheet that has changed since they
 * looked, or a preview that couldn't be made.
 *
 * @param props.rest - The rest being planned.
 * @param props.onFocusLost - Moves focus on when a strip's button goes.
 */
export function RestStrips({ rest, onFocusLost }: { rest: Rest; onFocusLost: () => void }) {
    const { failure, error, sheet, seen, isCurrent } = rest;
    const failed = failure && describeRestFailure(failure, sheet, isCurrent);
    const changes = seen && describeSheetChanges(seen.sheet, sheet);
    const isShort = rest.length === 'short';
    const isAdjusted = isShort ? seen?.isCut : seen?.isSplitDropped;

    return (
        <>
            {failed && (
                <Strip
                    onFocusLost={onFocusLost}
                    lead={failed.lead}
                    detail={[failed.detail, (isAdjusted || (isShort && seen)) && choicesText(rest)]
                        .filter(Boolean)
                        .join(' ')}
                    {...(failed.mayBeTaken && {
                        action: 'Dismiss',
                        onAction: rest.dismissFailure,
                    })}
                />
            )}
            {!failed && (changes || isAdjusted) && (
                <Strip
                    onFocusLost={onFocusLost}
                    lead="The sheet changed while this was open."
                    detail={[changes, choicesText(rest), 'Check what changes, then rest.']
                        .filter(Boolean)
                        .join(' ')}
                />
            )}
            {error && (
                <Strip
                    onFocusLost={onFocusLost}
                    {...(isRefusal(error)
                        ? {
                              lead: "This rest can't be taken.",
                              detail: failureReason({ reason: 'refused', error, body: rest.body }),
                          }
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
        const rolls = spends.filter(isRolled).length;
        const other = seen?.isRollLost ? 'other ' : '';
        const kept = rolls > 0 && `Your ${other}${rolls === 1 ? 'roll is' : 'rolls are'} kept.`;
        const cut = seen?.isRollLost
            ? 'There were fewer hit dice left than you rolled, so that roll is gone.'
            : seen?.isCut &&
              'There were fewer hit dice left than you chose, so the number came down.';
        if (cut || kept) return [cut, kept].filter(Boolean).join(' ');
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

type StripProps = ComponentProps<typeof FailureStrip> & { onFocusLost: () => void };

/** A strip that screen readers are told of, and that gives up focus when its button goes. */
function Strip({ onFocusLost, ...props }: StripProps) {
    return (
        <KeepsFocus works={props.action !== undefined} onLost={onFocusLost}>
            <FailureStrip {...props} />
        </KeepsFocus>
    );
}
