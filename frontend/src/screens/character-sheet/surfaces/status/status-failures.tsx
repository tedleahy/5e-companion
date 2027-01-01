import { StyleSheet, View } from 'react-native';

import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';

import type { useStatus } from './use-status';

type Failure = ReturnType<typeof useStatus>['failures'][number];

/**
 * What became of the changes to one thing that failed, to go beside its control.
 *
 * @param props.failures - Those changes, with what to say of each.
 * @param props.focusControl - Moves focus to the control, because a strip goes when its button is
 *   pressed.
 */
export function StatusFailures({
    failures,
    focusControl,
}: {
    failures: Failure[];
    focusControl: () => void;
}) {
    return failures.map((failure) => (
        <FailureStrip key={failure.target} failure={failure} focusControl={focusControl} />
    ));
}

function FailureStrip({ failure, focusControl }: { failure: Failure; focusControl: () => void }) {
    const { lead, detail, canRetry } = failure.text;
    useAnnouncement(`${lead} ${detail}`);

    return (
        <View role="alert" style={styles.strip}>
            <WarningStrip
                lead={lead}
                detail={detail}
                inBlock
                action={canRetry ? 'Try again' : 'Dismiss'}
                onAction={() => {
                    focusControl();
                    if (canRetry) failure.retry();
                    else failure.dismiss();
                }}
            />
        </View>
    );
}

// Clear of the shadow on a row's Count down.
const styles = StyleSheet.create({ strip: { marginVertical: 4 } });
