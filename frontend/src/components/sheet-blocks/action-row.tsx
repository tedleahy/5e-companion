import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Mark as ApiMark } from '@/api/character-sheet';
import { InsetPressable } from '@/components/inset-pressable';
import { Mark } from '@/components/marks';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors } from '@/theme';

import { RowText } from './row-text';

type ActionRowProps = {
    name: string;
    quantity?: number;
    summary: string | null;
    marks?: ApiMark[];
    expanded?: boolean;
    ruled?: boolean;
};

/**
 * A row that opens the details of an action, spell, feature or item. The whole row is one button.
 * Large text moves the marks under the text, so that a long word in the name doesn't split.
 *
 * @param props.name - The row's name.
 * @param props.quantity - How many there are. Shown after the name, as `×2`, when above 1.
 * @param props.summary - The line under the name, or null for none.
 * @param props.marks - Small labels after the text, in order.
 * @param props.expanded - For a row that opens in place, whether it's open. Its chevron points
 *   down. Leave it out for a row that opens a screen.
 * @param props.ruled - Whether to draw a rule above the row. Every row in a block but its first.
 */
export function ActionRow({
    name,
    quantity,
    summary,
    marks = [],
    expanded,
    ruled = false,
}: ActionRowProps) {
    const stacked = useStackedRows();

    return (
        <InsetPressable aria-expanded={expanded} style={[styles.row, ruled && styles.ruled]}>
            <View
                testID="action-row-content"
                style={[styles.content, stacked && styles.contentStacked]}
            >
                <RowText name={name} quantity={quantity} summary={summary} stacked={stacked} />
                {marks.length > 0 && (
                    <View style={[styles.marks, !stacked && styles.marksBeside]}>
                        {marks.map(({ label, tone }) => (
                            <Mark key={label} label={label} tone={tone} />
                        ))}
                    </View>
                )}
            </View>
            <Chevron direction={expanded === undefined ? 'right' : 'down'} />
        </InsetPressable>
    );
}

const CHEVRON_PATHS = { right: 'M3 1l4 4-4 4', down: 'M1 3l4 4 4-4' };

function Chevron({ direction }: { direction: 'right' | 'down' }) {
    return (
        <Svg
            aria-hidden
            testID={`chevron-${direction}`}
            width={10}
            height={10}
            viewBox="0 0 10 10"
            fill="none"
            stroke={colors.structural}
            strokeWidth={1.8}
        >
            <Path d={CHEVRON_PATHS[direction]} />
        </Svg>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 44,
        paddingVertical: 9,
    },
    ruled: {
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    content: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    contentStacked: {
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 6,
    },
    marks: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    marksBeside: {
        justifyContent: 'flex-end',
        // A slot the player typed can be any length, and the name matters more.
        maxWidth: '50%',
    },
});
