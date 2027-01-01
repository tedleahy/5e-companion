import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';
import { Platform, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { PrintPressable } from '@/components/print-pressable';
import { VisuallyHidden } from '@/components/visually-hidden';
import { colors, fonts } from '@/theme';

import { MAX_PIPS, PipRow } from './pip-row';

type Uses = {
    current: number;
    maximum: number | null;
    unlimited: boolean;
};

type ResourceUsesProps = Uses & {
    name: string;
    onChange: (count: number) => void;
    ref?: Ref<ViewInstance>;
};

/** Pips need at least one box and enough boxes to show every remaining use. */
export function hasPips<T extends Uses>(resource: T): resource is T & { maximum: number } {
    const { current, maximum, unlimited } = resource;
    return (
        !unlimited && maximum !== null && maximum > 0 && maximum <= MAX_PIPS && current <= maximum
    );
}

/**
 * The uses of one resource: a pip each, or a count between minus and plus when pips can't show
 * the count. Unlimited uses show an infinity sign, with nothing to spend.
 *
 * @param props.name - The resource's name, which also names its control.
 * @param props.current - The uses left. Not shown when they're unlimited.
 * @param props.maximum - The uses there are after resting, or null when that's unknown or unlimited.
 * @param props.unlimited - Whether the uses never run out.
 * @param props.onChange - Saves a new count, within the limits.
 * @param props.ref - Set to the row of pips, or to minus. Unlimited uses have no control to set.
 */
export function ResourceUses(props: ResourceUsesProps) {
    const { name, current, maximum, onChange, ref } = props;
    if (props.unlimited) {
        return (
            <Spoken words="Unlimited">
                <Text style={styles.unlimited}>∞</Text>
            </Spoken>
        );
    }
    if (hasPips(props)) {
        const { maximum: pips } = props;
        return (
            <PipRow ref={ref} label={name} current={current} maximum={pips} onChange={onChange} />
        );
    }

    const count = (
        <Text style={styles.count}>
            <Text style={styles.current}>{current}</Text>/{maximum ?? '?'}
        </Text>
    );

    return (
        <View testID="pool" style={styles.pool}>
            <Step
                ref={ref}
                label={`Spend 1 from ${name}`}
                sign={'−'}
                disabled={current === 0}
                onPress={() => onChange(current - 1)}
            />
            {maximum === null ? (
                <Spoken words={`${current} left, maximum unknown`}>{count}</Spoken>
            ) : (
                count
            )}
            <Step
                label={`Restore 1 to ${name}`}
                sign="+"
                disabled={maximum !== null && current >= maximum}
                onPress={() => onChange(current + 1)}
            />
        </View>
    );
}

type StepProps = {
    label: string;
    sign: string;
    disabled: boolean;
    onPress: () => void;
    ref?: Ref<ViewInstance>;
};

/**
 * Minus or plus. A disabled one keeps keyboard focus, so spending the last use doesn't drop it to the top
 * of the page.
 */
function Step({ label, sign, disabled, onPress, ref }: StepProps) {
    const buttonRef = useRef<ViewInstance>(null);
    useImperativeHandle(ref, () => buttonRef.current!);
    useEffect(() => {
        // React Native Web drops `aria-disabled` from a Pressable. Its `disabled` would lose the focus.
        const button = buttonRef.current as unknown as Partial<Element> | null;
        if (Platform.OS === 'web') button?.setAttribute?.('aria-disabled', String(disabled));
    }, [disabled]);

    return (
        <PrintPressable
            {...{ ref: buttonRef }}
            role="button"
            aria-label={label}
            aria-disabled={disabled}
            depth={3}
            // The card's own color, which doesn't show on it.
            shadowToken={disabled ? 'card' : undefined}
            hitSlop={2}
            onPress={disabled ? undefined : onPress}
            style={[styles.step, disabled && styles.stepDisabled]}
        >
            <Text allowFontScaling={false} style={[styles.sign, disabled && styles.signDisabled]}>
                {sign}
            </Text>
        </PrintPressable>
    );
}

/**
 * Has screen readers say words in place of a symbol they'd read badly or skip.
 *
 * @param props.words - What to say.
 * @param props.children - The text to show.
 */
function Spoken({ words, children }: { words: string; children: ReactNode }) {
    // The web ignores a label on an element with no role, so there the symbol is hidden and a hidden
    // line says the words instead.
    if (Platform.OS !== 'web') {
        return (
            <View accessible aria-label={words}>
                {children}
            </View>
        );
    }

    return (
        <View>
            <View aria-hidden>{children}</View>
            <VisuallyHidden>
                <Text>{words}</Text>
            </VisuallyHidden>
        </View>
    );
}

const styles = StyleSheet.create({
    pool: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    count: {
        fontFamily: fonts.medium,
        fontSize: 12.5,
        color: colors.dim,
    },
    current: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
    unlimited: {
        fontFamily: fonts.bold,
        // The font draws this sign small, so it needs a bigger size to hold its own beside 22-point pips.
        fontSize: 34,
        lineHeight: 34,
        color: colors.structural,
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
    stepDisabled: {
        borderColor: colors.rule,
        // Only touch and the mouse. It still takes focus.
        pointerEvents: 'none',
    },
    sign: {
        fontFamily: fonts.bold,
        fontSize: 20,
        color: colors.structural,
    },
    signDisabled: {
        color: colors.dim,
    },
});
