import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { VisuallyHidden } from '@/components/visually-hidden';
import { colors, fonts } from '@/theme';

/** One tile: a short number or word over what it is. */
export type NumberTile = {
    /** The caption under the value, such as `Save DC` or `Perception`. Unique within a row. */
    label: string;
    /** What to show, such as `15`, `+7`, `Cha` or `8 hours`. Null shows a dash. */
    value: string | null;
};

/**
 * A row of numbers with their captions, such as a casting card's ability, save DC and attack, or
 * the passive scores. They show values and aren't controls.
 *
 * @param props.tiles - The tiles in order. The frames always draw three.
 */
export function NumberTiles({ tiles }: { tiles: NumberTile[] }) {
    // An enlarged "Investigation" doesn't fit in a third of the row, so the tiles stack instead.
    const stacked = useWindowDimensions().fontScale > 1;

    return (
        <View style={[styles.tiles, stacked && styles.stacked]}>
            {tiles.map(({ label, value }) => (
                <Tile key={label} label={label} value={value} />
            ))}
        </View>
    );
}

/**
 * Screen readers hear the caption first, as in "Save DC 15" or "Perception not set", rather than the
 * value and a dash.
 */
function Tile({ label, value }: NumberTile) {
    const name = `${label} ${value ?? 'not set'}`;
    // Native screen readers read the tile's label in place of its text. The web ignores a label on
    // an element with no role, so there the text is hidden and a hidden line says it instead.
    const isWeb = Platform.OS === 'web';

    return (
        <View
            testID="number-tile"
            accessible={!isWeb}
            aria-label={isWeb ? undefined : name}
            style={styles.tile}
        >
            <Text aria-hidden={isWeb} style={[styles.value, value === null && styles.unknown]}>
                {value ?? '–'}
            </Text>
            <Text aria-hidden={isWeb} style={styles.label}>
                {label}
            </Text>
            {isWeb && (
                <VisuallyHidden>
                    <Text>{name}</Text>
                </VisuallyHidden>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    tiles: {
        flexDirection: 'row',
        gap: 7,
    },
    stacked: {
        flexDirection: 'column',
    },
    tile: {
        flex: 1,
        alignItems: 'center',
        paddingTop: 5,
        paddingBottom: 6,
        // Little enough that "Save DC" keeps to one line in a half-width casting card.
        paddingHorizontal: 2,
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    value: {
        fontFamily: fonts.bold,
        fontSize: 15,
        lineHeight: 16.5,
        color: colors.structural,
        textAlign: 'center',
    },
    unknown: {
        color: colors.dim,
    },
    label: {
        marginTop: 2,
        fontFamily: fonts.semiBold,
        fontSize: 10,
        color: colors.dim,
        textAlign: 'center',
    },
});
