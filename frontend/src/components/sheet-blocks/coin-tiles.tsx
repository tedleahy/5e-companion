import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { Money } from '@/api/character-sheet';
import { InsetPressable } from '@/components/inset-pressable';
import { colors, fonts } from '@/theme';

const COINS: [keyof Money, string][] = [
    ['copper', 'Copper'],
    ['silver', 'Silver'],
    ['electrum', 'Electrum'],
    ['gold', 'Gold'],
    ['platinum', 'Platinum'],
];

/**
 * A tile for each kind of coin, zero included. Each one opens its own pad.
 *
 * @param props.money - How many of each coin the character has.
 */
export function CoinTiles({ money }: { money: Money }) {
    // Five enlarged names don't fit across, so the tiles wrap to rows of three.
    const enlarged = useWindowDimensions().fontScale > 1;

    return (
        <View style={styles.tiles}>
            {COINS.map(([key, label]) => (
                <InsetPressable key={key} style={[styles.tile, enlarged && styles.third]}>
                    <Text style={styles.count}>{money[key]}</Text>
                    <Text style={styles.label}>{label}</Text>
                </InsetPressable>
            ))}
            {/* Takes the sixth place, so the last two tiles stay as wide as the first three. */}
            {enlarged && <View aria-hidden testID="coin-spacer" style={styles.third} />}
        </View>
    );
}

const styles = StyleSheet.create({
    tiles: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    tile: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minHeight: 52,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 6,
        paddingHorizontal: 2,
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    third: {
        // Too wide for four in a line, and growing evenly makes three equal columns.
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: '30%',
    },
    count: {
        fontFamily: fonts.bold,
        fontSize: 16,
        color: colors.structural,
    },
    label: {
        marginTop: 2,
        fontFamily: fonts.semiBold,
        fontSize: 10,
        color: colors.dim,
    },
});
