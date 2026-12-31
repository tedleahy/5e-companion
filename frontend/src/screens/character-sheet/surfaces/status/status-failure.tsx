import { View } from 'react-native';

import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';

import type { FailureText } from './describe-failure';

type StatusFailureProps = {
    failure: FailureText;
    onRetry: () => void;
    onDismiss: () => void;
};

/**
 * What became of a change that failed, with a button that makes it again when that's safe.
 *
 * @param props.failure - What to say.
 * @param props.onRetry - Makes the change again.
 * @param props.onDismiss - Forgets the failure.
 */
export function StatusFailure({ failure, onRetry, onDismiss }: StatusFailureProps) {
    const { lead, detail, canRetry } = failure;
    useAnnouncement(`${lead} ${detail}`);

    return (
        <View role="alert">
            <WarningStrip
                lead={lead}
                detail={detail}
                action={canRetry ? 'Try again' : 'Dismiss'}
                onAction={canRetry ? onRetry : onDismiss}
            />
        </View>
    );
}
