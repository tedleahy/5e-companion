import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { firstName, hitPoints as formatHitPoints } from '@/characters/display';
import { isFocusVisible } from '@/components/focus-visible';
import { Heading, type HeadingLevel } from '@/components/heading';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { MarkButton, type MarkTone } from '@/components/marks';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, dropShadow, fonts } from '@/theme';

import { ArmorRing } from './armor-ring';
import { plateFocusRing } from './focus-ring';
import { BackLink } from './icon-buttons';
import { plateControlProps } from './plate-control';

/** Above this system text size, the compact plate has no room for a status mark. */
const MAX_COMPACT_STATUS_FONT_SCALE = 1.3;

/** The most the compact plate's text grows. iOS goes past 3, which can't fit in one row. */
const MAX_COMPACT_TEXT_SCALE = 2;

export type CompactSheetPlateProps = {
    sheet: CharacterSheet;
    headingLevel?: HeadingLevel;
    attached?: boolean;
    testID?: string;
    onConcentrationPress?: () => void;
    onStatusPress?: () => void;
    onVitalsPress?: () => void;
    onArmorPress?: () => void;
};

/**
 * The single-row compact header plate shown while scrolled or on tabs that lead with dense content:
 * Back, first name, at most one priority status mark, compact hit points, and compact armor class.
 * Above a system text size of 1.3 the status mark is left out. The tall plate still has it.
 *
 * @param props.sheet - Full character sheet read from the API or fixtures.
 * @param props.headingLevel - Semantic heading level for the character's first name. Defaults to
 *   `1`.
 * @param props.attached - Drops the bottom accent shadow when `SheetTabs` sits directly underneath.
 *   Defaults to `true`.
 * @param props.testID - Optional test identifier on the outer plate container.
 * @param props.onConcentrationPress - Runs when a concentration status mark is pressed.
 * @param props.onStatusPress - Runs when a condition, exhaustion, or inspiration mark is pressed.
 * @param props.onVitalsPress - Runs when the compact hit points button is pressed.
 * @param props.onArmorPress - Runs when the compact armor class ring is pressed.
 */
export function CompactSheetPlate({
    sheet,
    headingLevel = 1,
    attached = true,
    testID,
    onConcentrationPress,
    onStatusPress,
    onVitalsPress,
    onArmorPress,
}: CompactSheetPlateProps) {
    const { fontScale } = useWindowDimensions();
    const status =
        fontScale > MAX_COMPACT_STATUS_FONT_SCALE
            ? null
            : pickCompactStatus(sheet, { onConcentrationPress, onStatusPress });

    return (
        <View
            testID={testID}
            style={[styles.compactPlate, !attached && { boxShadow: dropShadow(5, 'accent') }]}
        >
            <BackLink compact />
            <Heading
                level={headingLevel}
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_COMPACT_TEXT_SCALE}
                style={styles.compactName}
            >
                {firstName(sheet.name)}
            </Heading>
            {status ? (
                <MarkButton
                    label={status.label}
                    tone={status.tone}
                    aria-label={status.ariaLabel}
                    opensDialog={status.opensDialog}
                    plateControl={status.tone === 'conc' ? 'concentration' : 'status'}
                    style={styles.compactStatusMark}
                    onPress={status.onPress}
                />
            ) : null}
            <CompactHpButton
                current={sheet.hit_points.current}
                maximum={sheet.hit_points.maximum}
                temporary={sheet.hit_points.temporary}
                onPress={onVitalsPress}
            />
            <ArmorRing
                value={sheet.armor_class.value}
                overridden={sheet.armor_class.override !== null}
                size="compact"
                onPress={onArmorPress}
            />
        </View>
    );
}

type CompactStatus = {
    label: string;
    tone: MarkTone;
    ariaLabel: string;
    opensDialog: boolean;
    onPress?: () => void;
};

/** Picks the single highest-priority status mark for the compact plate: bad, then conc, then ok. */
function pickCompactStatus(
    sheet: CharacterSheet,
    handlers: { onConcentrationPress?: () => void; onStatusPress?: () => void },
): CompactStatus | null {
    const badLabels = [
        ...sheet.conditions.map((condition) => condition.name),
        ...(sheet.exhaustion_level > 0 ? [`Exhaustion ${sheet.exhaustion_level}`] : []),
    ];

    if (badLabels.length === 1) {
        return {
            label: badLabels[0],
            tone: 'bad',
            ariaLabel: `${badLabels[0]}, open status`,
            opensDialog: true,
            onPress: handlers.onStatusPress,
        };
    }

    if (badLabels.length > 1) {
        const label = `${badLabels[0]} +${badLabels.length - 1}`;
        return {
            label,
            tone: 'bad',
            ariaLabel: `${label}. ${badLabels.join(', ')}, open status`,
            opensDialog: true,
            onPress: handlers.onStatusPress,
        };
    }

    if (sheet.concentration) {
        const { name } = sheet.concentration;
        return {
            label: name,
            tone: 'conc',
            ariaLabel: `Concentrating on ${name}, open ${name}`,
            opensDialog: false,
            onPress: handlers.onConcentrationPress,
        };
    }

    if (sheet.inspiration) {
        return {
            label: 'Inspired',
            tone: 'ok',
            ariaLabel: 'Inspired, open status',
            opensDialog: true,
            onPress: handlers.onStatusPress,
        };
    }

    return null;
}

/** Compact hit points text size before the system text size is applied. */
const COMPACT_HP_TEXT = { fontSize: 12.5, lineHeight: 16 };

const COMPACT_HP_HIT_SLOP: HitSlop = { top: 10, bottom: 10, left: 0, right: 0 };

function CompactHpButton({
    current,
    maximum,
    temporary,
    onPress,
}: {
    current: number | null;
    maximum: number | null;
    temporary: number;
    onPress?: () => void;
}) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);
    const scale = useTextScale(MAX_COMPACT_TEXT_SCALE);
    const textSize = scaleText(COMPACT_HP_TEXT, scale);
    // Shares hitPoints()'s unset rule so a 0 maximum matches VitalsCutout as unset.
    const isSet = formatHitPoints({ current, maximum, temporary }).meter !== null;
    const ariaLabel = !isSet
        ? 'Hit points not set. Open the hit point pad'
        : temporary > 0
          ? `${current}/${maximum} +${temporary} temp hit points. Open the hit point pad`
          : `${current}/${maximum} hit points. Open the hit point pad`;

    return (
        <Pressable
            role="button"
            aria-label={ariaLabel}
            aria-haspopup="dialog"
            aria-expanded={false}
            {...plateControlProps('hit-points')}
            hitSlop={COMPACT_HP_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.compactHp,
                pressed && styles.compactHpPressed,
                focusVisible && plateFocusRing,
            ]}
        >
            <HitArea hitSlop={COMPACT_HP_HIT_SLOP} />
            {isSet ? (
                <>
                    <Text
                        allowFontScaling={false}
                        numberOfLines={1}
                        style={[styles.compactHpText, textSize]}
                    >
                        <Text allowFontScaling={false} style={styles.compactHpCurrent}>
                            {current}
                        </Text>
                        /{maximum}
                    </Text>
                    {temporary > 0 ? (
                        <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[styles.compactHpTemp, textSize]}
                        >
                            {/* Enlarged text has no room for the word. The accessible name keeps it. */}
                            {scale > 1 ? `+${temporary}` : `+${temporary} temp`}
                        </Text>
                    ) : null}
                </>
            ) : (
                <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    style={[styles.compactHpUnset, textSize]}
                >
                    –
                </Text>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    compactPlate: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        paddingVertical: 9,
        paddingHorizontal: 12,
        backgroundColor: colors.structural,
    },
    compactName: {
        flex: 1,
        minWidth: 48,
        fontFamily: fonts.bold,
        fontSize: 14.5,
        letterSpacing: -0.29,
        color: colors.onStructural,
    },
    compactStatusMark: {
        alignSelf: 'center',
        flexShrink: 1,
        maxWidth: 112,
    },
    compactHp: {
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
    compactHpPressed: {
        boxShadow: `inset 0 0 0 2px ${colors.structural}`,
    },
    compactHpText: {
        fontFamily: fonts.medium,
        color: colors.dim,
    },
    compactHpCurrent: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
    compactHpTemp: {
        fontFamily: fonts.medium,
        color: colors.overprint,
    },
    compactHpUnset: {
        fontFamily: fonts.bold,
        color: colors.dim,
    },
});
