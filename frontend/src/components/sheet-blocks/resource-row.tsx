import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, typography } from '@/theme';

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
    summaryBelow?: boolean;
};

/**
 * Something with uses to spend: its name, a line about it, and its uses, as `ResourceUses` draws them.
 * The uses go under the text when the name would have to split a word to fit beside them.
 *
 * @param props.name - The visible name of the resource.
 * @param props.controlLabel - Accessible name for the uses control. Defaults to the visible name.
 * @param props.summary - The line under the name.
 * @param props.current - The uses left.
 * @param props.maximum - The uses there are after resting, or null when that's unknown or unlimited.
 * @param props.unlimited - Whether the uses never run out.
 * @param props.ruled - Whether to draw a rule above the row. Every row in a block but its first.
 * @param props.summaryBelow - Whether the summary gets the full width under the name and uses, for a
 *   narrow card. Past 1.3 text the uses go under both lines whatever this says.
 */
export function ResourceRow({
    name,
    controlLabel = name,
    summary,
    current,
    maximum,
    unlimited = false,
    ruled = false,
    summaryBelow = false,
}: ResourceRowProps) {
    const stacked = useStackedRows();
    const { fontScale } = useWindowDimensions();
    const uses = (
        <ResourceUses
            name={controlLabel}
            current={current}
            maximum={maximum}
            unlimited={unlimited}
        />
    );

    if (summaryBelow && !stacked) {
        return (
            <View testID="resource-row" style={[styles.rowBelow, ruled && styles.ruled]}>
                <View testID="resource-title-line" style={styles.titleLine}>
                    <Text style={[typography.rowName, styles.text, styles.name]}>{name}</Text>
                    {uses}
                </View>
                <Text style={[typography.rowSummary, styles.summary]}>{summary}</Text>
            </View>
        );
    }

    return (
        <View
            testID="resource-row"
            style={[styles.row, ruled && styles.ruled, stacked && styles.rowStacked]}
        >
            <View
                testID="resource-text"
                style={!stacked && [styles.text, { flexBasis: longestWordWidth(name) * fontScale }]}
            >
                <RowText name={name} summary={summary} stacked />
            </View>
            {uses}
        </View>
    );
}

/**
 * At least how wide a name's longest word is at normal text size, in points. Each kind of letter
 * counts as its widest in the bold font, so a word never gets less room than it needs.
 */
function longestWordWidth(name: string): number {
    const ems = name.split(/\s+/).map((word) =>
        [...word].reduce((sum, letter) => {
            if (/[ijl'’.,]/.test(letter)) return sum + 0.3;
            if (/[frt]/.test(letter)) return sum + 0.46;
            return sum + (/[mw]/i.test(letter) ? 0.9 : 0.68);
        }, 0),
    );
    return Math.max(...ems) * typography.rowName.fontSize;
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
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
        flexWrap: 'nowrap',
        alignItems: 'flex-start',
    },
    // It can't shrink, because native layout ignores the basis of a row's only child that can both
    // grow and shrink, and the uses would never wrap.
    text: {
        flexGrow: 1,
        flexShrink: 0,
        maxWidth: '100%',
    },
    rowBelow: {
        flexDirection: 'column',
        gap: 4,
        paddingBottom: 11,
    },
    // Uses that don't fit beside the name wrap under it, so a long row of pips never splits a word.
    titleLine: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 10,
        rowGap: 4,
        // Pips answer 11 points below themselves, which the summary would otherwise cover.
        zIndex: 1,
    },
    name: {
        color: colors.text,
    },
    summary: {
        color: colors.dim,
    },
});
