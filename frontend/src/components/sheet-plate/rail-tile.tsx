import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { isFocusVisible } from '@/components/focus-visible';
import { OverrideBadge } from '@/components/override-badge';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

/** The most the text grows with the system text size. Three tiles still fit a 320-wide phone. */
const MAX_FONT_SCALE = 1.4;

type RailTileProps = {
    label: string;
    value: string | null;
    overridden?: boolean;
    onPlate?: boolean;
    onPress?: () => void;
};

/**
 * One card cutout tile in the tall header's stat rail (Initiative, Speed, Spell save, or
 * Proficiency). Always a button so every value on the plate can open its detail screen.
 *
 * @param props.label - Caption below the value, such as `Initiative` or `Spell save`.
 * @param props.value - Formatted stat value, or null to show a dim en dash.
 * @param props.overridden - Whether the player replaced the calculated value.
 * @param props.onPlate - Whether the tile sits on the structural plate and needs a light focus ring.
 * @param props.onPress - Runs when pressed. Leave unset until detail screens exist.
 */
export function RailTile({
    label,
    value,
    overridden = false,
    onPlate = true,
    onPress,
}: RailTileProps) {
    const scale = useTextScale(MAX_FONT_SCALE);
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);

    const accessibleName =
        value === null
            ? `${label} not set`
            : overridden
              ? `${value} ${label}, set by you`
              : `${value} ${label}`;

    return (
        <Pressable
            role="button"
            aria-label={accessibleName}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.tile,
                // Enlarged captions need different widths, so equal tiles would split "Initiative".
                scale > 1 && styles.tileFitsText,
                pressed && styles.pressed,
                focusVisible && [
                    styles.focusRing,
                    { outlineColor: onPlate ? colors.onStructural : colors.structural },
                ],
            ]}
        >
            {/* Nested Text with a newline keeps a space in DOM textContent so Label-in-Name matches "+2 Initiative". */}
            <Text
                allowFontScaling={false}
                style={[styles.textBlock, { lineHeight: CAPTION_TEXT.lineHeight * scale }]}
            >
                <Text
                    allowFontScaling={false}
                    style={[
                        styles.value,
                        scaleText(VALUE_TEXT, scale),
                        value === null && styles.unset,
                    ]}
                >
                    {value ?? '\u2013'}
                </Text>
                {'\n'}
                <Text
                    allowFontScaling={false}
                    style={[styles.caption, scaleText(CAPTION_TEXT, scale)]}
                >
                    {label}
                </Text>
            </Text>
            {overridden && <OverrideBadge pinned />}
        </Pressable>
    );
}

// Text sizes before the system text size is applied.
const VALUE_TEXT = { fontSize: 17, lineHeight: 19 };
const CAPTION_TEXT = { fontSize: 10, lineHeight: 14 };

const styles = StyleSheet.create({
    tile: {
        position: 'relative',
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minWidth: 0,
        minHeight: 44,
        paddingTop: 5,
        paddingBottom: 6,
        paddingHorizontal: 6,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
    },
    tileFitsText: {
        flexBasis: 'auto',
    },
    pressed: {
        boxShadow: `inset 0 0 0 2px ${colors.structural}`,
    },
    focusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 3,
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
        fontFamily: fonts.semiBold,
        color: colors.dim,
    },
});
