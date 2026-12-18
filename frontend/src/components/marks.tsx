import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Mark as ApiMark } from '@/api/character-sheet';
import { colors, fonts, typography } from '@/theme';

import { isFocusVisible } from './focus-visible';
import { HitArea } from './hit-area';

/** Visual tone for a mark: `ok` (structural), `bad` (accent), or `conc` (overprint). */
export type MarkTone = ApiMark['tone'];

const TONE_COLORS: Record<MarkTone, { border: string; ink: string }> = {
    ok: { border: colors.structural, ink: colors.structural },
    bad: { border: colors.accent, ink: colors.accentText },
    conc: { border: colors.overprint, ink: colors.overprint },
};

const MARK_BORDER_WIDTH = 1.5;
const VERTICAL_HIT_SLOP = 10;

// Marks are ~24 points tall, so 10 points above and below reaches 44 without intruding sideways
// into a 6-point or 9-point row gap; minWidth: 44 guarantees horizontal target size even for 1-char labels.
const MARK_BUTTON_HIT_SLOP = {
    top: VERTICAL_HIT_SLOP,
    bottom: VERTICAL_HIT_SLOP,
    left: 0,
    right: 0,
};

type MarkProps = {
    label: string;
    tone?: MarkTone;
};

/**
 * A small outlined label on a card fill for statuses, sources, and active effects. Text the player
 * typed can be long, so it wraps when its container is too narrow.
 *
 * @param props.label - Short visible status text.
 * @param props.tone - Ink role: `ok` for ready/source, `bad` for danger/condition, `conc` for
 *   concentration or active effects. Defaults to `ok`.
 */
export function Mark({ label, tone = 'ok' }: MarkProps) {
    const { border, ink } = TONE_COLORS[tone];

    return (
        <View style={[styles.mark, styles.wrappingMark, { borderColor: border }]}>
            <Text style={[typography.mark, styles.markText, { color: ink }]}>{label}</Text>
        </View>
    );
}

type MarkButtonProps = {
    label: string;
    tone?: MarkTone;
    'aria-label': string;
    opensDialog?: boolean;
    onPlate?: boolean;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
};

/**
 * Interactive mark used on the sheet header plates. Shows an inset press ring in its own ink color
 * and guarantees a 44-by-44 hit area via `minWidth: 44` and vertical hit slop.
 *
 * @param props.label - Short visible status text.
 * @param props.tone - Ink role for border, text, and pressed inset ring. Defaults to `ok`.
 * @param props['aria-label'] - Accessible name including the visible text and what pressing opens.
 * @param props.opensDialog - Whether pressing opens a modal sheet (sets `aria-haspopup="dialog"`).
 * @param props.onPlate - Whether the mark sits on the structural plate and needs a light focus ring.
 * @param props.onPress - Runs when pressed. Leave unset until status/detail screens exist.
 * @param props.style - Optional layout overrides, such as `maxWidth` and `flexShrink` on the
 *   compact plate.
 */
export function MarkButton({
    label,
    tone = 'ok',
    'aria-label': ariaLabel,
    opensDialog = false,
    onPlate = true,
    onPress,
    style,
}: MarkButtonProps) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);
    const { border, ink } = TONE_COLORS[tone];

    return (
        <Pressable
            role="button"
            aria-label={ariaLabel}
            aria-haspopup={opensDialog ? 'dialog' : undefined}
            aria-expanded={opensDialog ? false : undefined}
            hitSlop={MARK_BUTTON_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.mark,
                styles.markButton,
                { borderColor: border },
                pressed && { boxShadow: `inset 0 0 0 2px ${ink}` },
                focusVisible && [
                    styles.focusRing,
                    { outlineColor: onPlate ? colors.onStructural : colors.structural },
                ],
                style,
            ]}
        >
            <HitArea hitSlop={MARK_BUTTON_HIT_SLOP} borderWidth={MARK_BORDER_WIDTH} />
            <Text numberOfLines={1} style={[typography.mark, styles.markText, { color: ink }]}>
                {label}
            </Text>
        </Pressable>
    );
}

type ConditionButtonProps = {
    onPress?: () => void;
};

/**
 * The dashed `+ Condition` control on the tall header plate that opens the status sheet for
 * inspiration, conditions, and exhaustion.
 *
 * @param props.onPress - Runs when pressed. Leave unset until the status sheet exists.
 */
export function ConditionButton({ onPress }: ConditionButtonProps) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);

    return (
        <Pressable
            role="button"
            aria-label="Condition. Open status: inspiration, conditions and exhaustion"
            aria-haspopup="dialog"
            aria-expanded={false}
            hitSlop={MARK_BUTTON_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.condition,
                pressed && styles.conditionPressed,
                focusVisible && [styles.focusRing, { outlineColor: colors.onStructural }],
            ]}
        >
            <HitArea hitSlop={MARK_BUTTON_HIT_SLOP} borderWidth={MARK_BORDER_WIDTH} />
            <Svg
                aria-hidden
                width={11}
                height={11}
                viewBox="0 0 16 16"
                fill="none"
                strokeWidth={1.8}
            >
                <Path testID="condition-plus" d="M8 3v10M3 8h10" stroke={colors.onStructural} />
            </Svg>
            <Text numberOfLines={1} style={styles.conditionText}>
                Condition
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    mark: {
        position: 'relative',
        paddingVertical: 3,
        paddingHorizontal: 7,
        borderWidth: MARK_BORDER_WIDTH,
        backgroundColor: colors.card,
        alignSelf: 'flex-start',
    },
    wrappingMark: {
        maxWidth: '100%',
    },
    markButton: {
        minWidth: 44,
        alignItems: 'center',
    },
    markText: {
        maxWidth: '100%',
        lineHeight: 15,
    },
    condition: {
        position: 'relative',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 3,
        paddingLeft: 6,
        paddingRight: 8,
        borderWidth: MARK_BORDER_WIDTH,
        borderStyle: 'dashed',
        borderColor: colors.onStructural,
        alignSelf: 'flex-start',
    },
    conditionPressed: {
        boxShadow: `inset 0 0 0 2px ${colors.onStructural}`,
    },
    conditionText: {
        fontFamily: fonts.bold,
        fontSize: 11,
        lineHeight: 15,
        color: colors.onStructural,
    },
    focusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 3,
    },
});
