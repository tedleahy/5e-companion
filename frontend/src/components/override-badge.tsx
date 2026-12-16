import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

type OverrideBadgeProps = {
    pinned?: boolean;
};

/**
 * A small pencil badge marking a value the player replaced. The pencil shape carries the meaning so
 * it never depends on color alone. Hidden from screen readers because the control it marks states
 * "set by you" in its accessible name.
 *
 * @param props.pinned - Whether to position the badge at the parent's upper-right corner (`-7, -7`).
 */
export function OverrideBadge({ pinned = false }: OverrideBadgeProps) {
    return (
        <View aria-hidden testID="override-badge" style={[styles.badge, pinned && styles.pinned]}>
            <Svg width={11} height={11} viewBox="0 0 16 16" fill="none" strokeWidth={1.8}>
                <Path
                    testID="override-badge-pencil"
                    d="M3 13l.8-3.2L10.5 3 13 5.5l-6.7 6.7z"
                    stroke={colors.accentText}
                />
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        width: 18,
        height: 18,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        boxShadow: `0 0 0 1.5px ${colors.accentText}`,
    },
    pinned: {
        position: 'absolute',
        top: -7,
        right: -7,
    },
});
