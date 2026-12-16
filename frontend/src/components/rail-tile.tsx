import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts } from '@/theme';

import { isFocusVisible } from './focus-visible';
import { OverrideBadge } from './override-badge';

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
                pressed && styles.pressed,
                focusVisible && [
                    styles.focusRing,
                    { outlineColor: onPlate ? colors.onStructural : colors.structural },
                ],
            ]}
        >
            {/* Nested Text with a newline keeps a space in DOM textContent so Label-in-Name matches "+2 Initiative". */}
            <Text style={styles.textBlock}>
                <Text style={[styles.value, value === null && styles.unset]}>
                    {value ?? '\u2013'}
                </Text>
                {'\n'}
                <Text style={styles.caption}>{label}</Text>
            </Text>
            {overridden && <OverrideBadge pinned />}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    tile: {
        position: 'relative',
        flex: 1,
        minWidth: 0,
        minHeight: 44,
        paddingTop: 5,
        paddingBottom: 6,
        paddingHorizontal: 6,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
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
        fontSize: 17,
        lineHeight: 19,
        color: colors.structural,
    },
    unset: {
        color: colors.dim,
    },
    caption: {
        fontFamily: fonts.semiBold,
        fontSize: 10,
        lineHeight: 14,
        color: colors.dim,
    },
});
