import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { focusRings } from '@/components/focus-ring';
import { OverrideBadge } from '@/components/override-badge';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { plateControlProps, type PlateControl } from './plate-control';

/** The most the text grows with the system text size. Three tiles still fit a 320-wide phone. */
const MAX_FONT_SCALE = 1.4;

type RailTileProps = {
    label: string;
    value: string | null;
    overridden?: boolean;
    onPlate?: boolean;
    plateControl?: PlateControl;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
};

/**
 * One card cutout tile in the tall header's stat rail (Initiative, Speed, Spell save, or
 * Proficiency). Always a button so every value on the plate can open its detail screen.
 *
 * @param props.label - Caption below the value, such as `Initiative` or `Spell save`.
 * @param props.value - Formatted stat value, or null to show a dim en dash.
 * @param props.overridden - Whether the player replaced the calculated value.
 * @param props.onPlate - Whether the tile sits on the structural plate and needs a light focus ring.
 * @param props.plateControl - Which plate control the tile is, so that focus can follow it when the
 *   plates swap. Leave unset off the plates.
 * @param props.onPress - Runs when pressed. Leave unset until detail screens exist.
 * @param props.style - How wide the tile is. It shares its row equally by default.
 */
export function RailTile({
    label,
    value,
    overridden = false,
    onPlate = true,
    plateControl,
    onPress,
    style,
}: RailTileProps) {
    const scale = useTextScale(MAX_FONT_SCALE);
    const { pressed, focusVisible, handlers } = usePressFeedback();

    const accessibleName =
        value === null
            ? `${label} not set`
            : overridden
              ? `${value} ${label}, set by you`
              : `${value} ${label}`;

    return (
        <Pressable
            {...handlers}
            role="button"
            aria-label={accessibleName}
            {...plateControlProps(plateControl)}
            onPress={onPress}
            style={[
                styles.tile,
                // Enlarged captions need different widths, so equal tiles would split "Initiative".
                scale > 1 && styles.tileFitsText,
                pressed && styles.pressed,
                focusVisible && (onPlate ? focusRings.plate : focusRings.card),
                style,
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
