import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { hitPoints as formatHitPoints } from '@/characters/display';
import { focusRings } from '@/components/focus-ring';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { colors, fonts, typography } from '@/theme';

import { plateControlProps } from './plate-control';

const SEGMENTS = Array.from({ length: 10 }, (_, index) => index);

type VitalsCutoutProps = {
    hitPoints: CharacterSheet['hit_points'];
    onPlate?: boolean;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
};

/**
 * The card cutout on the tall sheet header holding the ten-segment hit point meter, an optional
 * overprint temporary hit point block, and the hit point line. The whole cutout is one button that
 * opens the hit point pad.
 *
 * @param props.hitPoints - Current, maximum, and temporary hit points from the character sheet.
 * @param props.onPlate - Whether the cutout sits on the structural plate and needs a light focus ring.
 * @param props.onPress - Runs when pressed. Leave unset until the hit point pad exists.
 * @param props.style - Additional layout styles for the cutout surface.
 */
export function VitalsCutout({ hitPoints, onPlate = true, onPress, style }: VitalsCutoutProps) {
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const gesture = useBreakpoint() === 'desktop' ? 'Click' : 'Tap';

    const { meter } = formatHitPoints(hitPoints);
    const hasTemp = meter !== null && hitPoints.temporary > 0;
    const fill = meter?.hurt ? colors.accent : colors.structural;

    return (
        <Pressable
            {...handlers}
            role="button"
            aria-haspopup="dialog"
            aria-expanded={false}
            {...plateControlProps('hit-points')}
            onPress={onPress}
            style={[
                styles.cutout,
                pressed && styles.pressed,
                focusVisible && (onPlate ? focusRings.plate : focusRings.card),
                style,
            ]}
        >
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
                        {`. ${gesture} to heal or damage.`}
                    </>
                ) : (
                    'Hit points not set'
                )}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    cutout: {
        minHeight: 44,
        justifyContent: 'center',
        paddingVertical: 9,
        paddingHorizontal: 10,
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
});
