import { Platform, View, type ViewInstance } from 'react-native';

import { WarningStrip } from '@/components/warning-strip';
import type { CounterFailure } from '@/hooks/use-counters';
import { useAnnouncement } from '@/hooks/use-announcement';

/**
 * Why a counter's last change wasn't saved, with a button to make it again.
 *
 * @param props.failure - What to say.
 * @param props.getControl - Returns the counter's control. It takes keyboard focus from the button,
 *   which goes when it's pressed.
 */
export function ResourceFailure({
    failure: { lead, detail, action, onAction, announced },
    getControl,
}: {
    failure: CounterFailure;
    getControl: () => ViewInstance | null | undefined;
}) {
    useAnnouncement(announced ? `${lead} ${detail}` : null);

    return (
        <View role={announced ? 'alert' : undefined}>
            <WarningStrip
                lead={lead}
                detail={detail}
                action={action}
                onAction={() => {
                    if (Platform.OS === 'web') getControl()?.focus();
                    onAction();
                }}
                inBlock
            />
        </View>
    );
}
