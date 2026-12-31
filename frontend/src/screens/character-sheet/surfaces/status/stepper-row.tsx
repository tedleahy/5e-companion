import { useRef } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { PrintPressable } from '@/components/print-pressable';
import { focusView } from '@/components/sheet-containers/focus';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts, typography } from '@/theme';

type StepperRowProps = {
    label: string;
    value: number;
    min: number;
    max: number;
    lowerLabel: string;
    raiseLabel: string;
    suffix?: string;
    inset?: boolean;
    raiseRef?: (view: ViewInstance | null) => void;
    lowerRef?: (view: ViewInstance | null) => void;
    onChange: (value: number) => void;
};

/**
 * A number that goes up and down one at a time, with its name at the left. At either end, focus goes to
 * the button that still works.
 *
 * @param props.label - What the number is.
 * @param props.value - The number now.
 * @param props.min - The lowest it goes.
 * @param props.max - The highest it goes, or Infinity.
 * @param props.lowerLabel - The minus button's name for screen readers, such as `One round less`.
 * @param props.raiseLabel - The plus button's name.
 * @param props.suffix - What follows the number, such as `of 6`.
 * @param props.inset - Whether to set it in from the ends of its rule, as a phone's rows are. Defaults to
 *   false.
 * @param props.raiseRef - Called with the plus button, to give it focus.
 * @param props.lowerRef - Called with the minus button, to give it focus.
 * @param props.onChange - Called with the new number.
 */
export function StepperRow({
    label,
    value,
    min,
    max,
    lowerLabel,
    raiseLabel,
    suffix,
    inset = false,
    raiseRef,
    lowerRef,
    onChange,
}: StepperRowProps) {
    const lower = useRef<ViewInstance | null>(null);
    const raise = useRef<ViewInstance | null>(null);
    // Two digits still fit between the buttons.
    const fontSize = 18 * useTextScale(1.4);

    const step = (to: number) => {
        onChange(to);
        if (to === min) focusView(raise.current);
        if (to === max) focusView(lower.current);
    };

    return (
        <View role="group" aria-label={label} style={[styles.row, inset && styles.inset]}>
            <Text style={[typography.rowName, styles.label]}>{label}</Text>
            <View style={styles.controls}>
                <StepButton
                    ref={(view) => {
                        lower.current = view;
                        lowerRef?.(view);
                    }}
                    sign="−"
                    label={lowerLabel}
                    disabled={value <= min}
                    onPress={() => step(value - 1)}
                />
                <Text
                    aria-live="polite"
                    allowFontScaling={false}
                    style={[styles.value, { fontSize }]}
                >
                    {value}
                </Text>
                <StepButton
                    ref={(view) => {
                        raise.current = view;
                        raiseRef?.(view);
                    }}
                    sign="+"
                    label={raiseLabel}
                    disabled={value >= max}
                    onPress={() => step(value + 1)}
                />
                {suffix !== undefined && <Text style={styles.suffix}>{suffix}</Text>}
            </View>
        </View>
    );
}

type StepButtonProps = {
    ref: (view: ViewInstance | null) => void;
    sign: string;
    label: string;
    disabled: boolean;
    onPress: () => void;
};

function StepButton({ ref, sign, label, disabled, onPress }: StepButtonProps) {
    const fontSize = 20 * useTextScale(1.4);
    return (
        <PrintPressable
            {...{ ref }}
            role="button"
            aria-label={label}
            disabled={disabled}
            depth={3}
            hitSlop={2}
            onPress={onPress}
            style={[styles.step, disabled && styles.stepDisabled]}
        >
            <Text
                allowFontScaling={false}
                style={[styles.sign, disabled && styles.signDisabled, { fontSize }]}
            >
                {sign}
            </Text>
        </PrintPressable>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        // Enlarged text drops the buttons under the label.
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 10,
        minHeight: 52,
        paddingVertical: 6,
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    inset: { paddingHorizontal: 8 },
    label: { flexGrow: 1, color: colors.text },
    controls: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 'auto' },
    value: { minWidth: 30, fontFamily: fonts.bold, textAlign: 'center', color: colors.structural },
    suffix: {
        minWidth: 32,
        fontFamily: fonts.semiBold,
        fontSize: 13,
        textAlign: 'right',
        color: colors.dim,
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
    // Not a border, because Android draws a border's change to a see-through color wrong.
    stepDisabled: { borderWidth: 0, boxShadow: `inset 0 0 0 2px ${colors.rule}` },
    sign: { fontFamily: fonts.bold, color: colors.structural },
    signDisabled: { color: colors.dim },
});
