import { StyleSheet } from 'react-native';

import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';

import { FailureStrip } from '../hit-points-failure';

import type { useStatus } from './use-status';

type StatusFailuresProps = {
    failures: ReturnType<typeof useStatus>['failures'];
    focusControl: (conditionKey?: string) => void;
    onOpenCustom?: () => void;
};

/**
 * What became of the changes to one thing that failed, to go beside its control.
 *
 * @param props.failures - Those changes, with what to say of each.
 * @param props.focusControl - Moves focus to the control, given the condition that it's for, if any. A
 *   strip goes when its button is pressed, or when a refresh finds the change saved.
 * @param props.onOpenCustom - Opens Add condition, where a custom condition can be dealt with. Leave it out
 *   for anything that can be dealt with here.
 */
export function StatusFailures({ failures, focusControl, onOpenCustom }: StatusFailuresProps) {
    return failures.map(({ target, text, retry, dismiss }) => {
        const { lead, detail, canRetry, conditionKey } = text;
        const leave = () => focusControl(conditionKey);
        return (
            <KeepsFocus key={target} onLost={leave} style={styles.strip}>
                <FailureStrip
                    lead={lead}
                    detail={detail}
                    inBlock
                    action={onOpenCustom ? 'Open Custom' : canRetry ? 'Try again' : 'Dismiss'}
                    onAction={() => {
                        if (onOpenCustom) return onOpenCustom();
                        leave();
                        if (canRetry) retry();
                        else dismiss();
                    }}
                />
            </KeepsFocus>
        );
    });
}

// Clear of the shadow on a row's Count down.
const styles = StyleSheet.create({ strip: { marginVertical: 4 } });
