import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { focusRings } from '@/components/focus-ring';
import { RowText } from '@/components/sheet-blocks/row-text';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { colors } from '@/theme';

const HINT = 'Spend it for advantage on an attack, save or check';

type InspirationRowProps = { checked: boolean; onChange: (checked: boolean) => void };

/**
 * The checkbox for having inspiration.
 *
 * @param props.checked - Whether the character has it.
 * @param props.onChange - Called with the other state.
 */
export function InspirationRow({ checked, onChange }: InspirationRowProps) {
    const { pressed, focusVisible, handlers } = usePressFeedback();
    return (
        <Pressable
            {...handlers}
            role="checkbox"
            aria-checked={checked}
            aria-label={`Inspiration. ${HINT}`}
            onPress={() => onChange(!checked)}
            style={styles.row}
        >
            <View
                style={[
                    styles.box,
                    checked && styles.boxChecked,
                    pressed && styles.boxPressed,
                    focusVisible && focusRings.card,
                ]}
            >
                {checked && (
                    <Svg
                        aria-hidden
                        width={14}
                        height={14}
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke={colors.onStructural}
                        strokeWidth={1.8}
                    >
                        <Path d="M3 8.5l3.2 3L13 4.5" />
                    </Svg>
                )}
            </View>
            <RowText name="Inspiration" summary={HINT} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 5 },
    box: {
        width: 22,
        height: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        boxShadow: `inset 0 0 0 2px ${colors.structural}`,
    },
    boxChecked: { backgroundColor: colors.structural },
    boxPressed: {
        boxShadow: `inset 0 0 0 2px ${colors.structural}, inset 0 0 0 4px ${colors.card}`,
    },
});
