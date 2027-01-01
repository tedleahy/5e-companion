import { useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';

import { ordinal, resourceSummary } from '@/characters/display';
import { pipRowWidth } from '@/components/sheet-blocks/pip-row';
import { ResourceFailure } from '@/components/sheet-blocks/resource-failure';
import { hasPips, ResourceUses } from '@/components/sheet-blocks/resource-uses';
import { RowText } from '@/components/sheet-blocks/row-text';
import type { Counter } from '@/hooks/use-counters';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

/** Room for the widest level, "4th", at normal text size, in points. */
const LABEL_WIDTH = 28;
/** Between a level's label and its pips, in points. */
const LABEL_GAP = 10;

type SlotGridProps = {
    slots: Counter[];
    ruled?: boolean;
};

/**
 * Every level of spell slots as one entry in Resources: two columns read across, each level with
 * its own pips. A grid too narrow for two gets one column. So does enlarged text, and a level that
 * needs a count between minus and plus. A level that didn't save says so under the grid.
 *
 * @param props.slots - The `spell_slots` resources, in the API's order. At least two, since a
 *   single level is an ordinary row. They all come back on the same rest, so the first one's line
 *   heads the grid.
 * @param props.ruled - Whether to draw a rule above it. Every entry in a block but its first.
 */
export function SlotGrid({ slots, ruled = false }: SlotGridProps) {
    const { fontScale } = useWindowDimensions();
    const stacked = useStackedRows();
    const controls = useRef<Record<string, ViewInstance | null>>({});
    const oneColumn = stacked || !slots.every(hasPips);
    // Grows with the text, so the pips still line up down the column.
    const labelWidth = LABEL_WIDTH * fontScale;
    // Every level reserves room for the longest row of pips. Two that don't fit side by side wrap,
    // and the levels all wrap together.
    const longestPips = pipRowWidth(Math.max(...slots.map(({ maximum }) => maximum ?? 0)));
    const twoColumns = { minWidth: labelWidth + LABEL_GAP + longestPips };

    return (
        <View testID="slot-grid" style={[styles.entry, ruled && styles.ruled]}>
            <RowText name="Spell slots" summary={resourceSummary(slots[0])} stacked />
            <View style={styles.grid}>
                {slots.map(({ id, name, slot_level, current, maximum, unlimited, onChange }) => (
                    <View
                        key={id}
                        testID="slot-level"
                        style={[styles.level, oneColumn ? styles.fullWidth : twoColumns]}
                    >
                        <Text style={[styles.label, { width: labelWidth }]}>
                            {slot_level !== null && ordinal(slot_level)}
                        </Text>
                        <ResourceUses
                            name={name}
                            current={current}
                            maximum={maximum}
                            unlimited={unlimited}
                            onChange={onChange}
                            ref={(control) => {
                                controls.current[id] = control;
                            }}
                        />
                    </View>
                ))}
            </View>
            {slots.map(
                ({ id, failure }) =>
                    failure && (
                        <ResourceFailure
                            key={id}
                            failure={failure}
                            getControl={() => controls.current[id]}
                        />
                    ),
            )}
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
        gap: LABEL_GAP,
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
