import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { hitPoints as formatHitPoints } from '@/characters/display';
import { focusRings } from '@/components/focus-ring';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { usePressVerb } from '@/hooks/use-press-verb';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts, typography } from '@/theme';

import { plateControlProps } from './plate-control';

const SEGMENTS = Array.from({ length: 10 }, (_, index) => index);

/** Brings the 24-point compact cutout up to 44. */
const COMPACT_HIT_SLOP: HitSlop = { top: 10, bottom: 10, left: 0, right: 0 };

type VitalsCutoutProps = {
    hitPoints: CharacterSheet['hit_points'];
    size?: 'default' | 'compact';
    onPlate?: boolean;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
};

/**
 * The card cutout for hit points on the header plates. On a tall plate it holds the ten-segment
 * meter, an optional overprint temporary hit point block, and the hit point line. On a compact one
 * it's only the numbers. The whole cutout is one button that opens the hit point pad, and keeps its
 * keyboard focus when its size changes.
 *
 * @param props.hitPoints - Current, maximum, and temporary hit points from the character sheet.
 * @param props.size - `default` for a tall plate, or `compact` for a one-row plate.
 * @param props.onPlate - Whether the cutout sits on the structural plate and needs a light focus ring.
 * @param props.onPress - Runs when pressed. Leave unset until the hit point pad exists.
 * @param props.style - Additional layout styles for the cutout surface.
 */
export function VitalsCutout({
    hitPoints,
    size = 'default',
    onPlate = true,
    onPress,
    style,
}: VitalsCutoutProps) {
    const compact = size === 'compact';
    const hitSlop = compact ? COMPACT_HIT_SLOP : undefined;
    const { pressed, focusVisible, handlers } = usePressFeedback();

    return (
        <Pressable
            {...handlers}
            role="button"
            aria-label={compact ? compactName(hitPoints) : undefined}
            aria-haspopup="dialog"
            aria-expanded={false}
            {...plateControlProps('hit-points')}
            hitSlop={hitSlop}
            onPress={onPress}
            style={[
                compact ? styles.compactCutout : styles.cutout,
                pressed && styles.pressed,
                focusVisible && (onPlate ? focusRings.plate : focusRings.card),
                style,
            ]}
        >
            {hitSlop && <HitArea hitSlop={hitSlop} />}
            {compact ? <Numbers hitPoints={hitPoints} /> : <MeterAndLine hitPoints={hitPoints} />}
        </Pressable>
    );
}

type ContentProps = Pick<VitalsCutoutProps, 'hitPoints'>;

/** What the tall cutout holds: the meter with any temporary block, then the hit point line. */
function MeterAndLine({ hitPoints }: ContentProps) {
    const pressVerb = usePressVerb();
    const { meter } = formatHitPoints(hitPoints);
    const hasTemp = meter !== null && hitPoints.temporary > 0;
    const fill = meter?.hurt ? colors.accent : colors.structural;

    return (
        <>
            {meter && (
                <View aria-hidden style={styles.meterRow}>
                    <View style={styles.meter}>
                        {SEGMENTS.map((index) => (
                            <View
                                key={index}
                                testID="vitals-segment"
                                style={[
                                    styles.segment,
                                    { backgroundColor: index < meter.filled ? fill : colors.track },
                                ]}
                            />
                        ))}
                    </View>
                    {hasTemp && <View testID="vitals-temp" style={styles.temp} />}
                </View>
            )}
            <Text style={[typography.hitPointLine, styles.line, meter && styles.lineUnderMeter]}>
                {meter ? (
                    <>
                        <Text style={[styles.bold, meter.hurt && styles.hurt]}>
                            {hitPoints.current}
                        </Text>
                        /{hitPoints.maximum} hit points
                        {hasTemp && (
                            <>
                                , <Text style={styles.bold}>{hitPoints.temporary}</Text> temporary
                            </>
                        )}
                        {/* One string, because text split in pieces loses the kerning between them. */}
                        {`. ${pressVerb} to heal or damage.`}
                    </>
                ) : (
                    'Hit points not set'
                )}
            </Text>
        </>
    );
}

/** The most the compact numbers grow. iOS goes past 3, which can't fit in one row. */
const MAX_COMPACT_SCALE = 2;

/** The compact numbers' size before the system text size is applied. */
const COMPACT_TEXT = { fontSize: 12.5, lineHeight: 16 };

/** What the compact cutout holds: `31/44 +5 temp`, or a dash when hit points aren't set. */
function Numbers({ hitPoints }: ContentProps) {
    const { current, maximum, temporary } = hitPoints;
    const scale = useTextScale(MAX_COMPACT_SCALE);
    const textSize = scaleText(COMPACT_TEXT, scale);

    if (!isSet(hitPoints)) {
        return (
            <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[styles.bold, styles.unset, textSize]}
            >
                –
            </Text>
        );
    }

    return (
        <>
            <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[styles.compactText, styles.line, textSize]}
            >
                <Text allowFontScaling={false} style={styles.bold}>
                    {current}
                </Text>
                /{maximum}
            </Text>
            {temporary > 0 && (
                <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    style={[styles.compactText, styles.compactTemp, textSize]}
                >
                    {/* Enlarged text has no room for the word. The accessible name keeps it. */}
                    {scale > 1 ? `+${temporary}` : `+${temporary} temp`}
                </Text>
            )}
        </>
    );
}

/** The compact cutout's accessible name, which says what its bare numbers are. */
function compactName(hitPoints: ContentProps['hitPoints']): string {
    const { current, maximum, temporary } = hitPoints;
    if (!isSet(hitPoints)) return 'Hit points not set. Open the hit point pad';

    const temp = temporary > 0 ? ` +${temporary} temp` : '';
    return `${current}/${maximum}${temp} hit points. Open the hit point pad`;
}

/** Whether there are hit points to show, by the rule the meter uses: a maximum of 0 isn't set. */
function isSet(hitPoints: ContentProps['hitPoints']): boolean {
    return formatHitPoints(hitPoints).meter !== null;
}

const styles = StyleSheet.create({
    cutout: {
        minHeight: 44,
        justifyContent: 'center',
        paddingVertical: 9,
        paddingHorizontal: 10,
        backgroundColor: colors.card,
    },
    compactCutout: {
        position: 'relative',
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'center',
        gap: 5,
        flexShrink: 0,
        minWidth: 44,
        paddingVertical: 4,
        paddingHorizontal: 8,
        backgroundColor: colors.card,
    },
    pressed: {
        boxShadow: `inset 0 0 0 2px ${colors.structural}`,
    },
    meterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
    },
    meter: {
        flex: 1,
        flexDirection: 'row',
        gap: 2,
    },
    segment: {
        flex: 1,
        height: 13,
    },
    temp: {
        width: 40,
        height: 13,
        backgroundColor: colors.overprint,
    },
    line: {
        color: colors.dim,
    },
    lineUnderMeter: {
        marginTop: 6,
    },
    bold: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
    hurt: {
        color: colors.accentText,
    },
    unset: {
        color: colors.dim,
    },
    compactText: {
        fontFamily: fonts.medium,
    },
    compactTemp: {
        color: colors.overprint,
    },
});
