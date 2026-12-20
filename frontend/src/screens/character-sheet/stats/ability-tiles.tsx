import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { AbilityScore } from '@/api/character-sheet';
import { ABILITY_NAMES, formatSigned } from '@/characters/display';
import { VisuallyHidden } from '@/components/visually-hidden';
import { colors, fonts } from '@/theme';

/**
 * The six ability scores as wash tiles: name, signed modifier and score. Displays three equal
 * columns at normal text size, and wraps to two columns when text is enlarged so long names like
 * "Constitution" stay on one line. Not interactive in view mode.
 *
 * @param props.abilities - The character's six abilities, in the API's order.
 */
export function AbilityTiles({ abilities }: { abilities: AbilityScore[] }) {
    // Enlarged "Constitution" splits in a third of a phone block, so enlarged text uses two columns.
    const twoColumns = useWindowDimensions().fontScale > 1;

    return (
        <View testID="ability-tiles" style={styles.grid}>
            {abilities.map((entry) => (
                <AbilityTile key={entry.ability} entry={entry} twoColumns={twoColumns} />
            ))}
        </View>
    );
}

function AbilityTile({ entry, twoColumns }: { entry: AbilityScore; twoColumns: boolean }) {
    const label = ABILITY_NAMES[entry.ability];
    const modifier = formatSigned(entry.modifier);
    const score = entry.score === null ? null : String(entry.score);
    const accessibleName =
        modifier === null && score === null
            ? `${label} not set`
            : `${label} ${modifier ?? 'not set'}, score ${score ?? 'not set'}`;
    // Native screen readers read the tile's label in place of its text. The web ignores a label on
    // an element with no role, so there the visible text is hidden and a hidden line says it instead.
    const isWeb = Platform.OS === 'web';

    return (
        <View
            testID="ability-tile"
            accessible={!isWeb}
            aria-label={isWeb ? undefined : accessibleName}
            style={[styles.tile, twoColumns && styles.twoColumns]}
        >
            <Text aria-hidden={isWeb} style={styles.name}>
                {label}
            </Text>
            <Text aria-hidden={isWeb} style={[styles.modifier, modifier === null && styles.unset]}>
                {modifier ?? '–'}
            </Text>
            <Text aria-hidden={isWeb} style={styles.score}>
                {score ?? '–'}
            </Text>
            {isWeb && (
                <VisuallyHidden>
                    <Text>{accessibleName}</Text>
                </VisuallyHidden>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    tile: {
        alignItems: 'center',
        paddingTop: 7,
        paddingBottom: 8,
        paddingHorizontal: 6,
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
        // Fits three across and never four; growing evenly makes three equal columns.
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: '28%',
    },
    twoColumns: {
        // Fits two across and never three; growing evenly makes two equal columns.
        flexBasis: '40%',
    },
    name: {
        fontFamily: fonts.semiBold,
        fontSize: 10.5,
        color: colors.dim,
        textAlign: 'center',
    },
    modifier: {
        marginTop: 2,
        fontFamily: fonts.bold,
        fontSize: 22,
        lineHeight: 24.2,
        color: colors.structural,
        textAlign: 'center',
    },
    unset: {
        color: colors.dim,
    },
    score: {
        marginTop: 1,
        fontFamily: fonts.medium,
        fontSize: 11,
        color: colors.dim,
        textAlign: 'center',
    },
});
