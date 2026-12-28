import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { MarkButton } from '@/components/marks';

import { ConditionButton } from './condition-button';

type StatusMarksProps = {
    sheet: CharacterSheet;
    onConcentrationPress?: () => void;
    onStatusPress?: () => void;
    style?: StyleProp<ViewStyle>;
    children?: ReactNode;
};

/**
 * The status marks on the tall plates, worst first, then the Condition button. They wrap when they
 * run out of room.
 *
 * @param props.sheet - The character whose conditions, exhaustion, concentration and inspiration to
 *   show.
 * @param props.onConcentrationPress - Runs when the concentration mark is pressed.
 * @param props.onStatusPress - Runs when any other mark or the Condition button is pressed.
 * @param props.style - Where the marks go on their plate.
 * @param props.children - Anything that follows the Condition button in the same row.
 */
export function StatusMarks({
    sheet,
    onConcentrationPress,
    onStatusPress,
    style,
    children,
}: StatusMarksProps) {
    return (
        <View style={[styles.marks, style]}>
            {sheet.conditions.map((condition) => (
                <MarkButton
                    key={condition.key}
                    label={condition.name}
                    tone="bad"
                    aria-label={`${condition.name}, open status`}
                    opensDialog
                    plateControl="status"
                    plateStatus={`condition:${condition.key}`}
                    onPress={onStatusPress}
                    style={styles.typedName}
                />
            ))}
            {sheet.exhaustion_level > 0 ? (
                <MarkButton
                    label={`Exhaustion ${sheet.exhaustion_level}`}
                    tone="bad"
                    aria-label={`Exhaustion ${sheet.exhaustion_level}, open status`}
                    opensDialog
                    plateControl="status"
                    plateStatus="exhaustion"
                    onPress={onStatusPress}
                />
            ) : null}
            {sheet.concentration ? (
                <MarkButton
                    label={`Concentrating: ${sheet.concentration.name}`}
                    tone="conc"
                    aria-label={`Concentrating: ${sheet.concentration.name}, open ${sheet.concentration.name}`}
                    plateControl="concentration"
                    onPress={onConcentrationPress}
                    style={styles.typedName}
                />
            ) : null}
            {sheet.inspiration ? (
                <MarkButton
                    label="Inspired"
                    tone="ok"
                    aria-label="Inspired, open status"
                    opensDialog
                    plateControl="status"
                    plateStatus="inspiration"
                    onPress={onStatusPress}
                />
            ) : null}
            <ConditionButton onPress={onStatusPress} />
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    marks: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        columnGap: 6,
        // 21 points keeps the 10-point vertical hit slop of wrapped mark rows from overlapping.
        rowGap: 21,
    },
    // A name the player typed can be wider than the row, so it ends in an ellipsis there.
    typedName: {
        maxWidth: '100%',
    },
});
