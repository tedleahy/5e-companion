import { useImperativeHandle, useRef, type Ref } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { focusView } from '@/components/sheet-containers/focus';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { StepButton } from '@/components/step-button';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts, typography } from '@/theme';

type StepperRowProps = {
    ref?: Ref<{ focus: () => void }>;
    label: string;
    value: number;
    min: number;
    max: number;
    lowerLabel: string;
    raiseLabel: string;
    suffix?: string;
    inset?: boolean;
    onChange: (value: number) => void;
};

/**
 * A number that goes up and down one at a time, with its name at the left. At either end, focus goes to
 * the button that still works.
 *
 * @param props.ref - Gives focus to whichever button can be pressed.
 * @param props.label - What the number is.
 * @param props.value - The number now.
 * @param props.min - The lowest it goes.
 * @param props.max - The highest it goes, or Infinity.
 * @param props.lowerLabel - The minus button's name for screen readers, such as `One round less`.
 * @param props.raiseLabel - The plus button's name.
 * @param props.suffix - What follows the number, such as `of 6`.
 * @param props.inset - Whether to set it in from the ends of its rule, as a phone's rows are. Defaults to
 *   false.
 * @param props.onChange - Called with the new number.
 */
export function StepperRow({
    ref,
    label,
    value,
    min,
    max,
    lowerLabel,
    raiseLabel,
    suffix,
    inset = false,
    onChange,
}: StepperRowProps) {
    const lower = useRef<ViewInstance | null>(null);
    const raise = useRef<ViewInstance | null>(null);
    // Two digits still fit between the buttons.
    const fontSize = 18 * useTextScale(1.4);

    const focus = () => focusView(value < max ? raise.current : lower.current);
    useImperativeHandle(ref, () => ({ focus }));

    return (
        <View role="group" aria-label={label} style={[styles.row, inset && styles.inset]}>
            <Text style={[typography.rowName, styles.label]}>{label}</Text>
            <View style={styles.controls}>
                <KeepsFocus works={value > min} onLost={focus}>
                    <StepButton
                        ref={lower}
                        size="small"
                        sign="−"
                        label={lowerLabel}
                        disabled={value <= min}
                        onPress={() => onChange(value - 1)}
                    />
                </KeepsFocus>
                <Text
                    aria-live="polite"
                    allowFontScaling={false}
                    style={[styles.value, { fontSize }]}
                >
                    {value}
                </Text>
                <KeepsFocus works={value < max} onLost={focus}>
                    <StepButton
                        ref={raise}
                        size="small"
                        sign="+"
                        label={raiseLabel}
                        disabled={value >= max}
                        onPress={() => onChange(value + 1)}
                    />
                </KeepsFocus>
                {suffix !== undefined && <Text style={styles.suffix}>{suffix}</Text>}
            </View>
        </View>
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
});
