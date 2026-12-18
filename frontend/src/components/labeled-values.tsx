import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

/** Fits "Appearance", the longest label on the sheet, at the default text size. */
const LABEL_WIDTH = 88;

/**
 * Short facts as a column of labels with their values beside them, such as the profile's alignment
 * and age.
 *
 * @param props.values - The pairs to show, in order. Labels are unique.
 */
export function LabeledValues({ values }: { values: { label: string; value: string }[] }) {
    const { fontScale } = useWindowDimensions();
    const stacked = useStackedRows();

    return (
        <View style={styles.list}>
            {values.map(({ label, value }) => (
                <View
                    key={label}
                    testID="labeled-value"
                    accessible
                    style={[styles.pair, stacked && styles.pairStacked]}
                >
                    <Text
                        role="term"
                        style={[
                            styles.text,
                            styles.label,
                            !stacked && { width: LABEL_WIDTH * fontScale },
                        ]}
                    >
                        {label}
                    </Text>
                    <Text
                        role="definition"
                        style={[styles.text, styles.value, !stacked && styles.beside]}
                    >
                        {value}
                    </Text>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    list: {
        gap: 7,
    },
    pair: {
        flexDirection: 'row',
        columnGap: 12,
    },
    pairStacked: {
        flexDirection: 'column',
    },
    text: {
        fontSize: 12.5,
        lineHeight: 18,
    },
    label: {
        fontFamily: fonts.semiBold,
        color: colors.dim,
    },
    value: {
        fontFamily: fonts.medium,
        color: colors.text,
    },
    beside: {
        flex: 1,
    },
});
