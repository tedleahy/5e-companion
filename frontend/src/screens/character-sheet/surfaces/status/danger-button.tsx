import { StyleSheet, Text } from 'react-native';

import { InsetPressable } from '@/components/inset-pressable';
import { colors, typography } from '@/theme';

/**
 * A full-width button for something the player would have to set up again, such as removing a condition.
 *
 * @param props.label - What it does.
 * @param props.onPress - Does it.
 */
export function DangerButton({ label, onPress }: { label: string; onPress: () => void }) {
    return (
        <InsetPressable ink="accentText" onPress={onPress} style={styles.button}>
            <Text style={[typography.buttonPrimaryMedium, styles.label]}>{label}</Text>
        </InsetPressable>
    );
}

const styles = StyleSheet.create({
    button: {
        minHeight: 46,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 10,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.accentText,
    },
    label: { textAlign: 'center', color: colors.accentText },
});
