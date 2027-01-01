import { useImperativeHandle, useRef, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { focusRings } from '@/components/focus-ring';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { focusView } from './focus';

type Option<Key extends string> = { key: Key; label: string; detail?: string };

/** Gives focus to the chosen option, or to the first before there is one. */
export type PadSwitchRef = { focus: () => void };

type PadSwitchProps<Key extends string> = {
    ref?: Ref<PadSwitchRef>;
    label: string;
    options: readonly Option<Key>[];
    onChange: (key: Key) => void;
    optionWidth: number;
    disabled?: boolean;
    onPlate?: boolean;
    outlined?: boolean;
} & ({ role: 'tablist'; value: Key } | { role: 'radiogroup'; value: Key | null });

/**
 * A row of choices in a pad. Enlarged text wraps it. On the web the arrow keys, Home and End move the
 * choice, and Tab lands on the chosen one, or on the first before there is one.
 *
 * @param props.ref - Gives focus to the choice that Tab lands on.
 * @param props.role - `tablist` when the choice changes what's shown, such as the coin, or `radiogroup`
 *   when it changes what the pad's action does, such as Gain or Spend.
 * @param props.label - What's being chosen, for screen readers.
 * @param props.options - The choices, in display order. A `detail` is a second line, such as how many
 *   dice are left.
 * @param props.value - The chosen one's key. Null for a question that hasn't been answered.
 * @param props.onChange - Called with the key of the one the player chooses.
 * @param props.optionWidth - The room the longest label needs at normal text size, in points.
 * @param props.disabled - Whether the choice can't be changed for now. Each one says so and keeps the focus it
 *   has. Only drawn for `outlined`. Defaults to false.
 * @param props.onPlate - Whether it's on the structural plate, as in a pad's header, not on a card.
 *   Defaults to false.
 * @param props.outlined - Whether each choice on a card has its own outline, for an answer that's kept,
 *   such as when a condition ends. Defaults to false.
 */
export function PadSwitch<Key extends string>({
    ref,
    role,
    label,
    options,
    value,
    onChange,
    optionWidth,
    disabled = false,
    onPlate = false,
    outlined = false,
}: PadSwitchProps<Key>) {
    const refs = useRef<Partial<Record<Key, ViewInstance | null>>>({});
    const flexBasis = optionWidth * useTextScale(Infinity);
    const look = onPlate ? 'plate' : outlined ? 'outlined' : 'card';
    const current = Math.max(
        options.findIndex(({ key }) => key === value),
        0,
    );

    useImperativeHandle(ref, () => ({
        focus: () => focusView(refs.current[options[current].key] ?? null),
    }));

    const handleKeyDown = (event: { key: string; preventDefault: () => void }) => {
        const to = {
            ArrowRight: current + 1,
            ArrowLeft: current - 1,
            // In tabs these are left for scrolling.
            ...(role === 'radiogroup' && { ArrowDown: current + 1, ArrowUp: current - 1 }),
            Home: 0,
            End: -1,
        }[event.key];
        if (to === undefined || disabled) return;

        event.preventDefault();
        const { key } = options[(to + options.length) % options.length];
        onChange(key);
        refs.current[key]?.focus();
    };

    return (
        <View role={role} aria-label={label} style={[styles.row, outlined && styles.outlinedRow]}>
            {options.map((option, index) => (
                <OptionButton
                    key={option.key}
                    ref={(view) => {
                        refs.current[option.key] = view;
                    }}
                    isTab={role === 'tablist'}
                    label={option.label}
                    detail={option.detail}
                    selected={option.key === value}
                    inTabOrder={index === current}
                    look={look}
                    flexBasis={flexBasis}
                    disabled={disabled}
                    onPress={disabled ? undefined : () => onChange(option.key)}
                    onKeyDown={handleKeyDown}
                />
            ))}
        </View>
    );
}

type OptionButtonProps = {
    ref: (view: ViewInstance | null) => void;
    isTab: boolean;
    label: string;
    detail?: string;
    selected: boolean;
    inTabOrder: boolean;
    look: keyof typeof LOOKS;
    flexBasis: number;
    disabled: boolean;
    onPress?: () => void;
    onKeyDown: (event: { key: string; preventDefault: () => void }) => void;
};

function OptionButton({
    ref,
    isTab,
    label,
    detail,
    selected,
    inTabOrder,
    look,
    flexBasis,
    disabled,
    onPress,
    onKeyDown,
}: OptionButtonProps) {
    const isWide = useBreakpoint() !== 'phone';
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const [fill, ink] = (disabled ? DISABLED_LOOK : LOOKS[look])[selected ? 'selected' : 'idle'];
    const isOutlined = look === 'outlined';
    const hitSlop = isOutlined ? undefined : HIT_SLOP;
    // On Android a tabIndex of -1 would also stop TalkBack from pressing it.
    const webProps =
        Platform.OS === 'web' && ({ tabIndex: inTabOrder ? 0 : -1, onKeyDown } as object);

    return (
        <Pressable
            ref={ref}
            role={isTab ? 'tab' : 'radio'}
            aria-label={detail && `${label}, ${detail}`}
            {...(isTab ? { 'aria-selected': selected } : { 'aria-checked': selected })}
            hitSlop={hitSlop}
            // Natively disabled, it would lose focus. React Native Web drops the first, but reads the second.
            {...{ 'aria-disabled': disabled, accessibilityDisabled: disabled }}
            onPress={onPress}
            {...handlers}
            {...webProps}
            style={[
                styles.option,
                isOutlined && styles.outlined,
                isOutlined && (isWide || detail) && styles.tallOutlined,
                { flexBasis, backgroundColor: colors[fill] },
                pressed && { boxShadow: `inset 0 0 0 2px ${colors[ink]}` },
                disabled && { boxShadow: `inset 0 0 0 1.5px ${colors.rule}` },
                focusVisible && (look === 'plate' ? focusRings.plate : focusRings.card),
            ]}
        >
            {hitSlop && <HitArea hitSlop={hitSlop} />}
            <Text
                style={[
                    styles[`${look}Label`],
                    selected && styles.selectedLabel,
                    { color: colors[ink] },
                ]}
            >
                {label}
            </Text>
            {detail && <Text style={[styles.detail, { color: colors[ink] }]}>{detail}</Text>}
        </Pressable>
    );
}

/** Each option's fill and ink. */
const LOOKS = {
    plate: { idle: ['chipOnPlate', 'onStructural'], selected: ['card', 'structural'] },
    card: { idle: ['chipOnPaper', 'dim'], selected: ['structural', 'onStructural'] },
    outlined: { idle: ['card', 'structural'], selected: ['structural', 'onStructural'] },
} as const;

const DISABLED_LOOK = { idle: ['card', 'dim'], selected: ['dim', 'onStructural'] } as const;

/** Brings a 34-point option up to 44. Wrapped rows meet halfway across the gap between them. */
const HIT_SLOP: HitSlop = { top: 5, bottom: 5 };

const styles = StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 5, rowGap: 10 },
    option: { flexGrow: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center' },
    outlinedRow: { gap: 6 },
    outlined: { minHeight: 44, boxShadow: `inset 0 0 0 1.5px ${colors.structural}` },
    tallOutlined: { minHeight: 56 },
    plateLabel: { fontFamily: fonts.semiBold, fontSize: 12 },
    cardLabel: { fontFamily: fonts.bold, fontSize: 12.5 },
    outlinedLabel: { fontFamily: fonts.semiBold, fontSize: 11.5 },
    selectedLabel: { fontFamily: fonts.bold },
    detail: { marginTop: 4, fontFamily: fonts.medium, fontSize: 11 },
});
