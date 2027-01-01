import { StyleSheet, Text } from 'react-native';

import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { PrintPressable } from './print-pressable';

type StepButtonProps = { sign: string; label: string; onPress: () => void };

/**
 * A square button that takes a number up or down.
 *
 * @param props.sign - What it shows: `+`, or `−` with a real minus sign.
 * @param props.label - Its name for screen readers, such as `One more`.
 * @param props.onPress - Takes the step.
 */
export function StepButton({ sign, label, onPress }: StepButtonProps) {
    const fontSize = SIGN_SIZE * useTextScale(1.4);
    return (
        <PrintPressable
            role="button"
            aria-label={label}
            depth={3}
            onPress={onPress}
            style={styles.button}
        >
            <Text allowFontScaling={false} style={[styles.sign, { fontSize }]}>
                {sign}
            </Text>
        </PrintPressable>
    );
}

const SIGN_SIZE = 24;

const styles = StyleSheet.create({
    button: {
        width: 52,
        height: 52,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    sign: { fontFamily: fonts.bold, color: colors.structural },
});
