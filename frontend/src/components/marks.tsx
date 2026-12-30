import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Mark as ApiMark } from '@/api/character-sheet';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { colors, typography } from '@/theme';

import { focusRings } from './focus-ring';
import { HitArea } from './hit-area';
import { useOpener } from './sheet-containers/surface-context';
import {
    plateControlProps,
    type PlateControl,
    type PlateStatus,
} from './sheet-plate/plate-control';

/** Visual tone for a mark: `ok` (structural), `bad` (accent), or `conc` (overprint). */
export type MarkTone = ApiMark['tone'];

const TONE_COLORS: Record<MarkTone, { border: string; ink: string }> = {
    ok: { border: colors.structural, ink: colors.structural },
    bad: { border: colors.accent, ink: colors.accentText },
    conc: { border: colors.overprint, ink: colors.overprint },
};

/** Outline width of every mark, and of the Condition button beside them. */
export const MARK_BORDER_WIDTH = 1.5;
const VERTICAL_HIT_SLOP = 10;

/**
 * Marks are ~24 points tall, so 10 points above and below reaches 44 without intruding sideways
 * into a 6-point or 9-point row gap. Give the button `minWidth: 44` so a short label is wide enough.
 */
export const MARK_BUTTON_HIT_SLOP = {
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
    standsForAll?: boolean;
    onPlate?: boolean;
    plateControl?: PlateControl;
    plateStatus?: PlateStatus;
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
 * @param props.standsForAll - Whether it's the plate's only way to Status, as `useOpener` takes it.
 * @param props.onPlate - Whether the mark sits on the structural plate and needs a light focus ring.
 * @param props.plateControl - Which header plate control the mark is, so focus can follow it when the
 *   plates swap. A `status` mark opens the sheet's Status. Leave unset off the plates.
 * @param props.plateStatus - Which status a `status` mark on a plate shows, as `plateControlProps`
 *   takes it.
 * @param props.onPress - Runs when a mark that doesn't open Status is pressed. Leave unset until detail
 *   screens exist.
 * @param props.style - Optional layout overrides, such as `maxWidth` and `flexShrink` on the
 *   compact plate.
 */
export function MarkButton({
    label,
    tone = 'ok',
    'aria-label': ariaLabel,
    standsForAll,
    onPlate = true,
    plateControl,
    plateStatus,
    onPress,
    style,
}: MarkButtonProps) {
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const opensStatus = plateControl === 'status';
    const { expanded, openerProps } = useOpener('status', plateStatus, standsForAll);
    const { border, ink } = TONE_COLORS[tone];

    return (
        <Pressable
            {...handlers}
            role="button"
            aria-label={ariaLabel}
            {...plateControlProps(plateControl, plateStatus)}
            hitSlop={MARK_BUTTON_HIT_SLOP}
            {...(opensStatus ? openerProps : { onPress })}
            style={[
                styles.mark,
                styles.markButton,
                { borderColor: border },
                (pressed || (opensStatus && expanded)) && { boxShadow: `inset 0 0 0 2px ${ink}` },
                focusVisible && (onPlate ? focusRings.plate : focusRings.card),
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
});
