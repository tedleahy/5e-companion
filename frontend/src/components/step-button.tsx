import type { Ref } from 'react';
import { StyleSheet, Text, type ViewInstance } from 'react-native';

import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { PrintPressable } from './print-pressable';

type StepButtonProps = {
    ref?: Ref<ViewInstance>;
    sign: string;
    label: string;
    size?: 'large' | 'small';
    disabled?: boolean;
    onPress: () => void;
};

/**
 * A square button that takes a number up or down.
 *
 * @param props.ref - Set to the button, such as to move focus to it.
 * @param props.sign - What it shows: `+`, or `−` with a real minus sign.
 * @param props.label - Its name for screen readers, such as `One more`.
 * @param props.size - `large` for a pad's main number, or `small` for a number in a row. Defaults to
 *   large.
 * @param props.disabled - Whether the number is as far as it goes, which draws the button flat. Defaults
 *   to false.
 * @param props.onPress - Takes the step.
 */
export function StepButton({
    ref,
    sign,
    label,
    size = 'large',
    disabled = false,
    onPress,
}: StepButtonProps) {
    const fontSize = (size === 'large' ? 24 : 20) * useTextScale(1.4);
    return (
        <PrintPressable
            ref={ref}
            role="button"
            aria-label={label}
            disabled={disabled}
            depth={3}
            hitSlop={size === 'small' ? 2 : undefined}
            onPress={onPress}
            style={[styles.button, styles[size], disabled && styles.disabled]}
        >
            <Text
                allowFontScaling={false}
                style={[styles.sign, disabled && styles.disabledSign, { fontSize }]}
            >
                {sign}
            </Text>
        </PrintPressable>
    );
}

const styles = StyleSheet.create({
    button: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    large: { width: 52, height: 52 },
    small: { width: 40, height: 40 },
    // Not a border, because Android draws a border's change to a see-through color wrong.
    disabled: { borderWidth: 0, boxShadow: `inset 0 0 0 2px ${colors.rule}` },
    sign: { fontFamily: fonts.bold, color: colors.structural },
    disabledSign: { color: colors.dim },
});
