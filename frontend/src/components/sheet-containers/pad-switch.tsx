import { useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { focusRings } from '@/components/focus-ring';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

type Option<Key extends string> = { key: Key; label: string };

type PadSwitchProps<Key extends string> = {
    role: 'tablist' | 'radiogroup';
    label: string;
    options: readonly Option<Key>[];
    value: Key;
    onChange: (key: Key) => void;
    optionWidth: number;
    disabled?: boolean;
    onPlate?: boolean;
    outlined?: boolean;
};

/**
 * A row of choices in a pad, one of them always chosen. Enlarged text wraps it. On the web the arrow
 * keys, Home and End move the choice, and Tab lands on the chosen one.
 *
 * @param props.role - `tablist` when the choice changes what's shown, such as the coin, or `radiogroup`
 *   when it changes what the pad's action does, such as Gain or Spend.
 * @param props.label - What's being chosen, for screen readers.
 * @param props.options - The choices, in display order.
 * @param props.value - The chosen one's key.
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
    const chosen = options.findIndex(({ key }) => key === value);

    const handleKeyDown = (event: { key: string; preventDefault: () => void }) => {
        const to = {
            ArrowRight: chosen + 1,
            ArrowLeft: chosen - 1,
            // In tabs these are left for scrolling.
            ...(role === 'radiogroup' && { ArrowDown: chosen + 1, ArrowUp: chosen - 1 }),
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
            {options.map((option) => (
                <OptionButton
                    key={option.key}
                    ref={(view) => {
                        refs.current[option.key] = view;
                    }}
                    isTab={role === 'tablist'}
                    label={option.label}
                    selected={option.key === value}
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
    selected: boolean;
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
    selected,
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
        Platform.OS === 'web' &&
        ({
            tabIndex: selected ? 0 : -1,
            onKeyDown,
            // React Native Web drops a Pressable's `aria-disabled`, but writes it for this.
            accessibilityDisabled: disabled,
        } as object);

    return (
        <Pressable
            ref={ref}
            role={isTab ? 'tab' : 'radio'}
            {...(isTab ? { 'aria-selected': selected } : { 'aria-checked': selected })}
            hitSlop={hitSlop}
            // Natively disabled, it would lose focus.
            aria-disabled={disabled}
            onPress={onPress}
            {...handlers}
            {...webProps}
            style={[
                styles.option,
                isOutlined && styles.outlined,
                isOutlined && isWide && styles.wideOutlined,
                { flexBasis, backgroundColor: colors[fill] },
                disabled && { boxShadow: `inset 0 0 0 1.5px ${colors.rule}` },
                pressed && !disabled && { boxShadow: `inset 0 0 0 2px ${colors[ink]}` },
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
    wideOutlined: { minHeight: 56 },
    plateLabel: { fontFamily: fonts.semiBold, fontSize: 12 },
    cardLabel: { fontFamily: fonts.bold, fontSize: 12.5 },
    outlinedLabel: { fontFamily: fonts.semiBold, fontSize: 11.5 },
    selectedLabel: { fontFamily: fonts.bold },
});
