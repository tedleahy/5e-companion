import { StyleSheet, Text, View } from 'react-native';

import { colors, typography } from '@/theme';

type RowTextProps = {
    name: string;
    quantity?: number;
    summary: string | null;
    stacked?: boolean;
};

/**
 * The left side of a row in a block: a bold name over a dim line. Fills the width the rest of the
 * row leaves.
 *
 * @param props.name - The row's name.
 * @param props.quantity - How many there are. Shown after the name, as `×2`, when above 1.
 * @param props.summary - The line under the name, or null for none.
 * @param props.stacked - Whether the rest of the row sits under the text instead of beside it.
 */
export function RowText({ name, quantity = 1, summary, stacked = false }: RowTextProps) {
    return (
        <View style={!stacked && styles.beside}>
            <Text style={[typography.rowName, styles.name]}>
                {name}
                {quantity > 1 && <Text style={styles.quantity}>{` ×${quantity}`}</Text>}
            </Text>
            {summary !== null && (
                <Text style={[typography.rowSummary, styles.summary]}>{summary}</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    beside: {
        flex: 1,
    },
    name: {
        color: colors.text,
    },
    quantity: {
        fontSize: 12.5,
        color: colors.dim,
    },
    summary: {
        marginTop: 1,
        color: colors.dim,
    },
});
