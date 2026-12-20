import { StyleSheet, View } from 'react-native';

import type { Resource } from '@/api/character-sheet';
import { ordinal } from '@/characters/display';
import { Block } from '@/components/sheet-blocks/block';
import { ResourceUses } from '@/components/sheet-blocks/resource-uses';
import { RowText } from '@/components/sheet-blocks/row-text';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors } from '@/theme';

import { restLabel } from './copy';

type SpellSlotsBlockProps = {
    slots: Resource[];
};

/**
 * The Spells tab's dedicated Spell slots block: one row per slot level with its uses left and pips,
 * headed by when the slots recover.
 *
 * @param props.slots - The character's `spell_slots` resources, in the API's order. Must be
 *   non-empty.
 */
export function SpellSlotsBlock({ slots }: SpellSlotsBlockProps) {
    const stacked = useStackedRows();

    return (
        <Block title="Spell slots" note={restLabel(slots[0].reset_on)}>
            {slots.map((slot, index) => (
                <View
                    key={slot.id}
                    testID="slot-row"
                    style={[styles.row, index > 0 && styles.ruled, stacked && styles.rowStacked]}
                >
                    <RowText
                        name={
                            slot.slot_level !== null
                                ? `${ordinal(slot.slot_level)} level`
                                : slot.name
                        }
                        summary={slotSummary(slot)}
                        stacked={stacked}
                    />
                    <ResourceUses
                        name={slot.name}
                        current={slot.current}
                        maximum={slot.maximum}
                        unlimited={slot.unlimited}
                    />
                </View>
            ))}
        </Block>
    );
}

function slotSummary({ current, maximum, unlimited }: Resource): string {
    if (unlimited) return 'Unlimited';
    if (maximum === null) return `${current} left`;
    return `${current} of ${maximum} left`;
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingBottom: 11,
    },
    ruled: {
        paddingTop: 11,
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    rowStacked: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
});
