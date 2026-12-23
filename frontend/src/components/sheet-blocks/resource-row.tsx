import { StyleSheet, View } from 'react-native';

import { useStackedRows } from '@/hooks/use-text-scale';
import { colors } from '@/theme';

import { ResourceUses } from './resource-uses';
import { RowText } from './row-text';

type ResourceRowProps = {
    name: string;
    controlLabel?: string;
    summary: string;
    current: number;
    maximum: number | null;
    unlimited?: boolean;
    ruled?: boolean;
};

/**
 * Something with uses to spend: its name, a line about it, and its uses, as `ResourceUses` draws them.
 *
 * @param props.name - The visible name of the resource.
 * @param props.controlLabel - Accessible name for the uses control. Defaults to the visible name.
 * @param props.summary - The line under the name.
 * @param props.current - The uses left.
 * @param props.maximum - The uses there are after resting, or null when that's unknown or unlimited.
 * @param props.unlimited - Whether the uses never run out.
 * @param props.ruled - Whether to draw a rule above the row. Every row in a block but its first.
 */
export function ResourceRow({
    name,
    controlLabel = name,
    summary,
    current,
    maximum,
    unlimited = false,
    ruled = false,
}: ResourceRowProps) {
    const stacked = useStackedRows();

    return (
        <View
            testID="resource-row"
            style={[styles.row, ruled && styles.ruled, stacked && styles.rowStacked]}
        >
            <RowText name={name} summary={summary} stacked={stacked} />
            <ResourceUses
                name={controlLabel}
                current={current}
                maximum={maximum}
                unlimited={unlimited}
            />
        </View>
    );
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
