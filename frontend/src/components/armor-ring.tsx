import { StyleSheet, Text } from 'react-native';

import { colors, fonts, typography } from '@/theme';

import { OverrideBadge } from './override-badge';
import { PrintPressable } from './print-pressable';

type ArmorRingProps = {
    value: number | null;
    overridden?: boolean;
    size?: 'default' | 'compact';
    onPlate?: boolean;
    onPress?: () => void;
};

/**
 * The circular armor class control on the sheet header plate, in tall (46-point) and compact
 * (36-point) sizes. Sinks onto its accent shadow when pressed and pins an override badge when the
 * player replaced the calculated value.
 *
 * @param props.value - The armor class to display, or null to show a dim en dash.
 * @param props.overridden - Whether the player replaced the calculated armor class.
 * @param props.size - `default` for the tall plate's 46-point ring, `compact` for the 36-point ring.
 * @param props.onPlate - Whether the ring sits on the structural plate and needs a light focus ring.
 * @param props.onPress - Runs when pressed. Leave unset until detail screens exist.
 */
export function ArmorRing({
    value,
    overridden = false,
    size = 'default',
    onPlate = true,
    onPress,
}: ArmorRingProps) {
    const compact = size === 'compact';
    const label =
        value === null
            ? 'AC not set, armor class'
            : overridden
              ? `${value} AC, armor class set by you`
              : `${value} AC, armor class`;

    return (
        <PrintPressable
            role="button"
            aria-label={label}
            depth={compact ? 2 : 3}
            onPlate={onPlate}
            // The compact ring is 36 points wide and tall; 4 points of slop brings it to 44 by 44.
            hitSlop={compact ? 4 : undefined}
            onPress={onPress}
            style={[styles.ring, compact ? styles.compactRing : styles.defaultRing]}
        >
            {/* Nested Text with a newline keeps a space in DOM textContent so Label-in-Name matches "13 AC". */}
            <Text
                maxFontSizeMultiplier={1.3}
                style={compact ? styles.compactTextBlock : styles.defaultTextBlock}
            >
                <Text
                    style={[
                        compact ? styles.compactValue : styles.defaultValue,
                        value === null ? styles.unset : styles.valueColor,
                    ]}
                >
                    {value === null ? '\u2013' : value}
                </Text>
                {'\n'}
                <Text
                    style={[typography.ringLabel, styles.caption, compact && styles.compactCaption]}
                >
                    AC
                </Text>
            </Text>
            {overridden && <OverrideBadge pinned />}
        </PrintPressable>
    );
}

const styles = StyleSheet.create({
    ring: {
        position: 'relative',
        flexShrink: 0,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    defaultRing: {
        width: 46,
        height: 46,
    },
    compactRing: {
        width: 36,
        height: 36,
    },
    defaultTextBlock: {
        textAlign: 'center',
        lineHeight: 14,
    },
    compactTextBlock: {
        textAlign: 'center',
        lineHeight: 11,
    },
    defaultValue: {
        fontFamily: fonts.bold,
        fontSize: 17,
        lineHeight: 17,
    },
    compactValue: {
        fontFamily: fonts.bold,
        fontSize: 13,
        lineHeight: 13,
    },
    valueColor: {
        color: colors.structural,
    },
    unset: {
        color: colors.dim,
    },
    caption: {
        lineHeight: 10,
        color: colors.structural,
    },
    compactCaption: {
        lineHeight: 9,
    },
});
