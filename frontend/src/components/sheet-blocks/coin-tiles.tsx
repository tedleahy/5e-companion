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
 * Room for each digit of a count, for the longest name, "Electrum", and beside either of them, in
 * points at the default text size. A little over what the font needs.
 */
const DIGIT_WIDTH = 10;
const NAME_WIDTH = 44;
const PADDING = 2;

/** The longest count that fits five tiles across a 720-point window's column with a scrollbar. */
const DIGITS_FIVE_ACROSS = 4;

/**
 * A tile for each kind of coin, zero included. Each one opens its own pad.
 *
 * @param props.money - How many of each coin the character has.
 */
export function CoinTiles({ money }: { money: Money }) {
    const { fontScale } = useWindowDimensions();
    const digits = Math.max(...COINS.map(([key]) => String(money[key]).length));
    // Five enlarged names or five-digit counts don't fit across, so the tiles wrap to rows of three.
    // The minimum width makes that two where a third of the block is still too narrow.
    const wrapped = (fontScale > 1 || digits > DIGITS_FIVE_ACROSS) && [
        styles.third,
        { minWidth: Math.max(digits * DIGIT_WIDTH, NAME_WIDTH) * fontScale + PADDING * 2 },
    ];

    return (
        <View style={styles.tiles}>
            {COINS.map(([key, label]) => (
                <InsetPressable key={key} style={[styles.tile, wrapped]}>
                    <Text style={styles.count}>{money[key]}</Text>
                    <Text style={styles.label}>{label}</Text>
                </InsetPressable>
            ))}
            {/* Takes the sixth place, so the last tiles stay as wide as the rest. */}
            {wrapped && <View aria-hidden testID="coin-spacer" style={wrapped} />}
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
        paddingHorizontal: PADDING,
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
