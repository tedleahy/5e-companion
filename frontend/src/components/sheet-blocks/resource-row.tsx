import { StyleSheet, Text, View } from 'react-native';

import { PrintPressable } from '@/components/print-pressable';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { MAX_PIPS, PipRow } from './pip-row';
import { RowText } from './row-text';

type ResourceRowProps = {
    name: string;
    summary: string;
    current: number;
    maximum: number;
    ruled?: boolean;
};

/**
 * Something with uses to spend: its name, a line about it, and a pip per use. A pool too big for
 * pips shows a count between minus and plus instead.
 *
 * @param props.name - The resource's name, which also names its control.
 * @param props.summary - The line under the name, from `resourceSummary`.
 * @param props.current - The uses left.
 * @param props.maximum - The uses there are after resting.
 * @param props.ruled - Whether to draw a rule above the row. Every row in a block but its first.
 */
export function ResourceRow({ name, summary, current, maximum, ruled = false }: ResourceRowProps) {
    const stacked = useStackedRows();

    return (
        <View
            testID="resource-row"
            style={[styles.row, ruled && styles.ruled, stacked && styles.rowStacked]}
        >
            <RowText name={name} summary={summary} stacked={stacked} />
            {maximum > MAX_PIPS ? (
                <Pool name={name} current={current} maximum={maximum} />
            ) : (
                <PipRow label={name} current={current} maximum={maximum} />
            )}
        </View>
    );
}

/** A count between minus and plus, for a pool too big for pips. */
function Pool({ name, current, maximum }: { name: string; current: number; maximum: number }) {
    return (
        <View testID="pool" style={styles.pool}>
            <Step label={`Spend 1 from ${name}`} sign={'−'} />
            <Text style={styles.count}>
                <Text style={styles.current}>{current}</Text>/{maximum}
            </Text>
            <Step label={`Restore 1 to ${name}`} sign="+" />
        </View>
    );
}

function Step({ label, sign }: { label: string; sign: string }) {
    return (
        <PrintPressable role="button" aria-label={label} depth={3} hitSlop={2} style={styles.step}>
            <Text allowFontScaling={false} style={styles.sign}>
                {sign}
            </Text>
        </PrintPressable>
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
    pool: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    count: {
        fontFamily: fonts.medium,
        fontSize: 12.5,
        color: colors.dim,
    },
    current: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
    step: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    sign: {
        fontFamily: fonts.bold,
        fontSize: 20,
        color: colors.structural,
    },
});
