import { useRef, useState, type ReactNode, type RefObject } from 'react';
import {
    Platform,
    StyleSheet,
    Text,
    TextInput,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';

import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts, typography } from '@/theme';

import { PrimaryButton } from './buttons';
import { InsetPressable } from './inset-pressable';
import { focusView } from './sheet-containers/focus';
import { StepButton } from './step-button';

/** The most Rails takes in one change. */
const MAX_AMOUNT = 999_999;

/**
 * Reads the text of an amount.
 *
 * @param text - What the player entered.
 * @returns The amount, 0 for no text, or null for anything but a whole number up to 999,999.
 */
export function readAmount(text: string): number | null {
    const digits = text.trim();
    if (!/^\d*$/.test(digits) || Number(digits) > MAX_AMOUNT) return null;
    return Number(digits);
}

/**
 * Whether there's room to type an amount. A phone gets buttons instead, whichever way up it is, because
 * its keyboard would cover the pad.
 */
export function useCanTypeAmount(): boolean {
    const isPhone = useBreakpoint() === 'phone';
    const { height } = useWindowDimensions();
    return !isPhone && (Platform.OS === 'web' || height >= MIN_KEYBOARD_HEIGHT);
}

type AmountPadProps = {
    ref?: RefObject<ViewInstance | null>;
    label: string;
    text: string;
    onChangeText: (text: string) => void;
    quickAmounts: readonly number[];
    note: ReactNode;
    problem?: string | null;
    action: string;
    onApply: (() => void) | null;
    children?: ReactNode;
};

/**
 * The controls for entering an amount and applying it: a stepper, quick amounts that add up, a line
 * saying what will happen, and the action. From 720 points wide the amount is also a field, where Enter
 * applies it, except in an app window too short for a keyboard. An amount that `readAmount` can't read
 * is never applied. Stepping down to 0 clears it.
 *
 * @param props.ref - Set to the first quick amount, to give focus to when something beside the pad goes.
 * @param props.label - The field's name for screen readers, such as `Gold amount`.
 * @param props.text - The amount as entered. Keep it above `SheetSurface`, so that it survives a resize.
 * @param props.onChangeText - Called with the new text.
 * @param props.quickAmounts - What each quick button adds.
 * @param props.note - What applying the amount will do.
 * @param props.problem - Why this amount can't be applied, shown in place of the note. Give a reason for
 *   an amount that `readAmount` can't read too, since the lowest amount depends on what it's for.
 * @param props.action - The button's label, naming the action and amount.
 * @param props.onApply - Applies the amount, or null while that isn't possible.
 * @param props.children - Shown above the button, such as why the last try failed.
 */
export function AmountPad({
    ref,
    label,
    text,
    onChangeText,
    quickAmounts,
    note,
    problem,
    action,
    onApply,
    children,
}: AmountPadProps) {
    const breakpoint = useBreakpoint();
    const amount = readAmount(text);
    const apply = amount === null ? null : onApply;
    const ownRef = useRef<ViewInstance>(null);
    const firstRef = ref ?? ownRef;

    const isButtonFocused = useRef(false);
    const press = () => {
        // The button is usually disabled next, which drops its focus. The keyboard would then be outside
        // the pad. A tap on a phone doesn't focus it, and then the pad needn't scroll either.
        if (isButtonFocused.current) focusView(firstRef.current);
        apply?.();
    };

    const add = (more: number) => {
        const next = Math.min(Math.max((amount ?? 0) + more, 0), MAX_AMOUNT);
        onChangeText(next === 0 ? '' : String(next));
    };

    return (
        <View>
            <View style={styles.stepper}>
                <StepButton sign="−" label="One less" onPress={() => add(-1)} />
                <Amount
                    label={label}
                    text={text}
                    onChangeText={onChangeText}
                    onSubmit={() => apply?.()}
                />
                <StepButton sign="+" label="One more" onPress={() => add(1)} />
            </View>
            <View style={styles.quick}>
                {quickAmounts.map((quick, index) => (
                    <InsetPressable
                        key={quick}
                        ref={index === 0 ? firstRef : undefined}
                        aria-label={`${quick} more`}
                        hitSlop={QUICK_HIT_SLOP}
                        onPress={() => add(quick)}
                        style={styles.quickButton}
                    >
                        <Text style={styles.quickText}>{quick}</Text>
                    </InsetPressable>
                ))}
            </View>
            {/* Read out as it changes, since the amount itself isn't. */}
            <Text aria-live="polite" style={[styles.note, problem ? styles.problem : null]}>
                {problem ?? note}
            </Text>
            {breakpoint === 'desktop' && (
                <Text style={styles.hint}>
                    Type an amount. <Text style={styles.key}>Enter</Text> applies it and{' '}
                    <Text style={styles.key}>Esc</Text> closes the panel.
                </Text>
            )}
            {children}
            <PrimaryButton
                label={action}
                disabled={apply === null}
                onPress={press}
                onFocus={() => {
                    isButtonFocused.current = true;
                }}
                onBlur={() => {
                    isButtonFocused.current = false;
                }}
                style={styles.apply}
            />
        </View>
    );
}

type AmountProps = Pick<AmountPadProps, 'label' | 'text' | 'onChangeText'> & {
    onSubmit: () => void;
};

/** The number itself: plain text on a phone, whichever way up, and a field from 720 points wide. */
function Amount({ label, text, onChangeText, onSubmit }: AmountProps) {
    const canType = useCanTypeAmount();
    const [focused, setFocused] = useState(false);
    // Six digits still fit between the steppers on a 360-wide phone.
    const fontSize = NUMBER_SIZE * useTextScale(1.25);

    if (!canType) {
        return (
            <Text
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.number, { fontSize }]}
            >
                {text || '0'}
            </Text>
        );
    }

    return (
        // Android brings back its own padding when an input's shadow changes, so the box draws it.
        <View style={[styles.field, focused && styles.fieldFocused]}>
            <TextInput
                aria-label={label}
                value={text}
                onChangeText={onChangeText}
                onSubmitEditing={onSubmit}
                // Escape only closes a side panel while focus is in it.
                blurOnSubmit={Platform.OS !== 'web'}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                inputMode="numeric"
                placeholder="0"
                placeholderTextColor={colors.dim}
                allowFontScaling={false}
                style={[styles.number, styles.input, { fontSize }]}
            />
        </View>
    );
}

/** The height in points under which the sheet's plate is one row, and a phone is on its side. */
const MIN_KEYBOARD_HEIGHT = 480;

const NUMBER_SIZE = 36;
/** Brings a 38-point quick amount up to 44, measured from inside its border on the web. */
const QUICK_HIT_SLOP = { top: 5, bottom: 5 };

const styles = StyleSheet.create({
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    number: {
        flex: 1,
        minWidth: 0,
        fontFamily: fonts.bold,
        textAlign: 'center',
        color: colors.structural,
    },
    field: {
        flex: 1,
        minWidth: 0,
        // Enlarged digits need more.
        minHeight: 52,
        justifyContent: 'center',
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    fieldFocused: { boxShadow: `inset 0 0 0 2px ${colors.structural}` },
    // The box shows focus.
    input: { flex: 0, padding: 0, outlineStyle: 'solid', outlineWidth: 0 },
    quick: { flexDirection: 'row', gap: 6, marginTop: 11 },
    quickButton: {
        flex: 1,
        minHeight: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: colors.structural,
    },
    quickText: { ...typography.buttonSecondary, color: colors.structural },
    note: {
        marginTop: 10,
        fontFamily: fonts.medium,
        fontSize: 11.5,
        lineHeight: 16.5,
        color: colors.dim,
    },
    problem: { fontFamily: fonts.bold, color: colors.accentText },
    hint: { marginTop: 8, fontFamily: fonts.medium, fontSize: 11, color: colors.dim },
    // Only the web draws a box around a word inside a sentence.
    key: {
        paddingVertical: 1,
        paddingHorizontal: 5,
        fontFamily: fonts.bold,
        fontSize: 10.5,
        color: colors.structural,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    apply: { marginTop: 11 },
});
