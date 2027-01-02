import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, typography } from '@/theme';

type RowProps = {
    testID: string;
    name: string;
    detail: string;
    first?: boolean;
    children: ReactNode;
};

/**
 * One row of a block: a name over its detail, and something at the right.
 *
 * @param props.testID - What tests find it by.
 * @param props.name - What the row is about.
 * @param props.detail - The dim line under the name.
 * @param props.first - Whether it's the block's first, which has no rule above it. Defaults to false.
 * @param props.children - A value, marks, a stepper or a button.
 */
export function Row({ testID, name, detail, first = false, children }: RowProps) {
    const { fontScale } = useWindowDimensions();
    return (
        <View testID={testID} style={[styles.row, first ? styles.firstRow : styles.ruled]}>
            <View style={[styles.text, { flexBasis: TEXT_WIDTH * fontScale }]}>
                <Text style={[typography.rowName, styles.name]}>{name}</Text>
                <Text style={[typography.rowSummary, styles.detail]}>{detail}</Text>
            </View>
            <View style={styles.end}>{children}</View>
        </View>
    );
}

/** The least room a row's text gets beside its value, at normal text size, in points. */
const TEXT_WIDTH = 120;

const styles = StyleSheet.create({
    // Enlarged text drops the value under the text.
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 10,
        rowGap: 6,
        paddingVertical: 9,
    },
    firstRow: { paddingTop: 0 },
    ruled: { borderTopWidth: 1.5, borderTopColor: colors.rule },
    // It can't shrink, because Android then ignores its basis and squeezes the text instead.
    text: { flexGrow: 1, flexShrink: 0, maxWidth: '100%' },
    name: { color: colors.text },
    detail: { marginTop: 1, color: colors.dim },
    end: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 10,
        marginLeft: 'auto',
    },
});
