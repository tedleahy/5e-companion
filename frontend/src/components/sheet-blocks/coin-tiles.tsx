import {
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import type { Money } from '@/api/character-sheet';
import { InsetPressable } from '@/components/inset-pressable';
import { useOpener } from '@/components/sheet-containers/surface-context';
import { colors, fonts } from '@/theme';

/** Each kind of coin with its name, in display order. */
export const COINS: readonly [keyof Money, string][] = [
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

type CoinTilesProps = { money: Money; onSelect?: (coin: keyof Money) => void };

/**
 * A tile for each kind of coin, zero included. Each one opens the money pad on its coin.
 *
 * @param props.money - How many of each coin the character has.
 * @param props.onSelect - Called with a pressed tile's coin instead of opening the pad, for the tiles
 *   inside the pad itself.
 */
export function CoinTiles({ money, onSelect }: CoinTilesProps) {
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
                <CoinTile
                    key={key}
                    coin={key}
                    label={label}
                    count={money[key]}
                    onSelect={onSelect}
                    style={wrapped}
                />
            ))}
            {/* Takes the sixth place, so the last tiles stay as wide as the rest. */}
            {wrapped && <View aria-hidden testID="coin-spacer" style={wrapped} />}
        </View>
    );
}

type CoinTileProps = Pick<CoinTilesProps, 'onSelect'> & {
    coin: keyof Money;
    label: string;
    count: number;
    style: StyleProp<ViewStyle>;
};

function CoinTile({ coin, label, count, onSelect, style }: CoinTileProps) {
    const { expanded, openerProps } = useOpener('money', coin);

    return (
        <InsetPressable
            testID={`coin-${coin}`}
            {...(onSelect ? { onPress: () => onSelect(coin) } : openerProps)}
            style={[styles.tile, expanded && !onSelect && styles.opened, style]}
        >
            <Text style={styles.count}>{count}</Text>
            <Text style={styles.label}>{label}</Text>
        </InsetPressable>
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
    opened: {
        boxShadow: `inset 0 0 0 2px ${colors.structural}`,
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
