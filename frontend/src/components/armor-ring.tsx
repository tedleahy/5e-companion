import { StyleSheet, Text, useWindowDimensions } from 'react-native';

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

/** The most the ring's text grows with the system text size, because the ring itself can't grow. */
const MAX_FONT_SCALE = 1.3;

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
    const { fontScale } = useWindowDimensions();
    // Scaled here instead of with maxFontSizeMultiplier, because Android applies that to fontSize
    // but not to lineHeight, which pushed AC out of the ring at large text sizes.
    const scale = Math.min(fontScale, MAX_FONT_SCALE);
    const textSize = compact ? COMPACT_TEXT : DEFAULT_TEXT;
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
                allowFontScaling={false}
                style={[styles.textBlock, { lineHeight: textSize.block.lineHeight * scale }]}
            >
                <Text
                    allowFontScaling={false}
                    style={[
                        styles.value,
                        scaleText(textSize.value, scale),
                        value === null && styles.unset,
                    ]}
                >
                    {value === null ? '\u2013' : value}
                </Text>
                {'\n'}
                <Text
                    allowFontScaling={false}
                    style={[
                        typography.ringLabel,
                        styles.caption,
                        scaleText(textSize.caption, scale),
                    ]}
                >
                    AC
                </Text>
            </Text>
            {overridden && <OverrideBadge pinned />}
        </PrintPressable>
    );
}

type TextSize = { fontSize: number; lineHeight: number };

function scaleText({ fontSize, lineHeight }: TextSize, scale: number): TextSize {
    return { fontSize: fontSize * scale, lineHeight: lineHeight * scale };
}

// Text sizes for each ring before the system text size is applied.
const DEFAULT_TEXT = {
    block: { lineHeight: 14 },
    value: { fontSize: 17, lineHeight: 17 },
    caption: { fontSize: typography.ringLabel.fontSize, lineHeight: 10 },
};
const COMPACT_TEXT = {
    block: { lineHeight: 11 },
    value: { fontSize: 13, lineHeight: 13 },
    caption: { fontSize: typography.ringLabel.fontSize, lineHeight: 9 },
};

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
    textBlock: {
        textAlign: 'center',
    },
    value: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
    unset: {
        color: colors.dim,
    },
    caption: {
        color: colors.structural,
    },
});
