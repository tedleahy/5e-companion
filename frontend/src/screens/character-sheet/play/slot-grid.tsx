import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { Resource } from '@/api/character-sheet';
import { ordinal, resourceSummary } from '@/characters/display';
import { hasPips, ResourceUses } from '@/components/sheet-blocks/resource-uses';
import { RowText } from '@/components/sheet-blocks/row-text';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

/** Room for the widest level, "4th", at normal text size, in points. */
const LABEL_WIDTH = 28;

type SlotGridProps = {
    slots: Resource[];
    ruled?: boolean;
};

/**
 * Every level of spell slots as one entry in Resources: two columns read across, each level with
 * its own pips. Enlarged text gets one column, because four pips no longer fit in half the width, and
 * so does a level that needs a count between minus and plus.
 *
 * @param props.slots - The `spell_slots` resources, in the API's order. At least two, since a
 *   single level is an ordinary row. They all come back on the same rest, so the first one's line
 *   heads the grid.
 * @param props.ruled - Whether to draw a rule above it. Every entry in a block but its first.
 */
export function SlotGrid({ slots, ruled = false }: SlotGridProps) {
    const { fontScale } = useWindowDimensions();
    const stacked = useStackedRows();
    const oneColumn = stacked || !slots.every(({ maximum }) => hasPips(maximum));

    return (
        <View testID="slot-grid" style={[styles.entry, ruled && styles.ruled]}>
            <RowText name="Spell slots" summary={resourceSummary(slots[0])} stacked />
            <View style={styles.grid}>
                {slots.map(({ id, name, slot_level, current, maximum, unlimited }) => (
                    <View
                        key={id}
                        testID="slot-level"
                        style={[styles.level, oneColumn && styles.fullWidth]}
                    >
                        {/* Grows with the text, so the pips still line up down the column. */}
                        <Text style={[styles.label, { width: LABEL_WIDTH * fontScale }]}>
                            {slot_level !== null && ordinal(slot_level)}
                        </Text>
                        <ResourceUses
                            name={name}
                            current={current}
                            maximum={maximum}
                            unlimited={unlimited}
                        />
                    </View>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    entry: {
        // The levels are 44 tall around 22-point pips, so they bring most of the space themselves.
        gap: 7,
    },
    ruled: {
        paddingTop: 11,
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: 14,
    },
    level: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 44,
        // Too wide for three in a line, and growing evenly makes two equal columns.
        flexGrow: 1,
        flexBasis: '40%',
    },
    fullWidth: {
        flexBasis: '100%',
    },
    label: {
        fontFamily: fonts.bold,
        fontSize: 12,
        color: colors.dim,
    },
});
