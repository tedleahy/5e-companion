import { StyleSheet, View } from 'react-native';

import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';

import type { useStatus } from './use-status';

type Failure = ReturnType<typeof useStatus>['failures'][number];

/**
 * What became of the changes to one thing that failed, to go beside its control.
 *
 * @param props.failures - Those changes, with what to say of each.
 * @param props.focusControl - Moves focus to the control, given the condition that it's for, if any. A
 *   strip goes when its button is pressed, or when a refresh finds the change saved.
 */
export function StatusFailures({
    failures,
    focusControl,
}: {
    failures: Failure[];
    focusControl: (conditionKey?: string) => void;
}) {
    return failures.map((failure) => (
        <FailureStrip key={failure.target} failure={failure} focusControl={focusControl} />
    ));
}

function FailureStrip({
    failure,
    focusControl,
}: {
    failure: Failure;
    focusControl: (conditionKey?: string) => void;
}) {
    const { lead, detail, canRetry, conditionKey } = failure.text;
    const leave = () => focusControl(conditionKey);
    useAnnouncement(`${lead} ${detail}`);

    return (
        <KeepsFocus onLost={leave}>
            <View role="alert" style={styles.strip}>
                <WarningStrip
                    lead={lead}
                    detail={detail}
                    inBlock
                    action={canRetry ? 'Try again' : 'Dismiss'}
                    onAction={() => {
                        leave();
                        if (canRetry) failure.retry();
                        else failure.dismiss();
                    }}
                />
            </View>
        </KeepsFocus>
    );
}

// Clear of the shadow on a row's Count down.
const styles = StyleSheet.create({ strip: { marginVertical: 4 } });
