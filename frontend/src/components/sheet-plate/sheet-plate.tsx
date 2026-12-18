import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { CharacterSheet } from '@/api/character-sheet';
import {
    firstName,
    formatSigned,
    hitPoints as formatHitPoints,
    sheetSubtitle,
} from '@/characters/display';
import { CharacterToken } from '@/components/character-token';
import { isFocusVisible } from '@/components/focus-visible';
import { Heading, type HeadingLevel } from '@/components/heading';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { ConditionButton, MarkButton, type MarkTone } from '@/components/marks';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, dropShadow, fonts } from '@/theme';

import { ArmorRing } from './armor-ring';
import { RailTile } from './rail-tile';
import { VitalsCutout } from './vitals-cutout';

export type SheetPlateProps = {
    sheet: CharacterSheet;
    headingLevel?: HeadingLevel;
    attached?: boolean;
    testID?: string;
    onMenuPress?: () => void;
    onVitalsPress?: () => void;
    onArmorPress?: () => void;
    onInitiativePress?: () => void;
    onSpeedPress?: () => void;
    onFourthTilePress?: () => void;
    onConcentrationPress?: () => void;
    onStatusPress?: () => void;
    onRestPress?: () => void;
};

/**
 * The tall structural header plate at the top of a character sheet: Back, token, name and
 * subtitle, sheet menu, vitals cutout, stat rail, and status marks with Condition and Rest.
 *
 * @param props.sheet - Full character sheet read from the API or fixtures.
 * @param props.headingLevel - Semantic heading level for the character's name. Defaults to `1`.
 * @param props.attached - Drops the bottom accent shadow when `SheetTabs` sits directly underneath.
 *   Defaults to `true`.
 * @param props.testID - Optional test identifier on the outer plate container.
 * @param props.onMenuPress - Runs when the sheet menu button is pressed.
 * @param props.onVitalsPress - Runs when the vitals cutout is pressed.
 * @param props.onArmorPress - Runs when the armor class ring is pressed.
 * @param props.onInitiativePress - Runs when the Initiative rail tile is pressed.
 * @param props.onSpeedPress - Runs when the Speed rail tile is pressed.
 * @param props.onFourthTilePress - Runs when the Spell save or Proficiency tile is pressed.
 * @param props.onConcentrationPress - Runs when the concentration mark is pressed.
 * @param props.onStatusPress - Runs when any condition, exhaustion, inspiration, or Condition
 *   button is pressed.
 * @param props.onRestPress - Runs when the Rest button is pressed.
 */
export function SheetPlate({
    sheet,
    headingLevel = 1,
    attached = true,
    testID,
    onMenuPress,
    onVitalsPress,
    onArmorPress,
    onInitiativePress,
    onSpeedPress,
    onFourthTilePress,
    onConcentrationPress,
    onStatusPress,
    onRestPress,
}: SheetPlateProps) {
    const sub = sheetSubtitle(sheet);
    const primaryCasting = sheet.spellcasting[0] ?? null;

    return (
        <View
            testID={testID}
            style={[styles.plate, !attached && { boxShadow: dropShadow(5, 'accent') }]}
        >
            <View style={styles.topRow}>
                <BackLink compact={false} />
                <CharacterToken
                    name={sheet.name}
                    size={56}
                    ink={sheet.token_ink}
                    level={sheet.total_level}
                    onPlate
                />
                <View style={styles.identity}>
                    <Heading level={headingLevel} numberOfLines={1} style={styles.name}>
                        {sheet.name}
                    </Heading>
                    {sub ? <Text style={styles.subtitle}>{sub}</Text> : null}
                </View>
                <MenuButton onPress={onMenuPress} />
            </View>

            <VitalsCutout
                hitPoints={sheet.hit_points}
                onPress={onVitalsPress}
                style={styles.vitalsWrap}
            />

            <View style={styles.rail}>
                <ArmorRing
                    value={sheet.armor_class.value}
                    overridden={sheet.armor_class.override !== null}
                    onPress={onArmorPress}
                />
                <RailTile
                    label="Initiative"
                    value={formatSigned(sheet.initiative.value)}
                    overridden={sheet.initiative.override !== null}
                    onPress={onInitiativePress}
                />
                <RailTile
                    label="Speed"
                    value={sheet.speed.value !== null ? String(sheet.speed.value) : null}
                    overridden={sheet.speed.override !== null}
                    onPress={onSpeedPress}
                />
                {primaryCasting ? (
                    <RailTile
                        label="Spell save"
                        value={
                            primaryCasting.save_dc.value !== null
                                ? String(primaryCasting.save_dc.value)
                                : null
                        }
                        overridden={primaryCasting.save_dc.override !== null}
                        onPress={onFourthTilePress}
                    />
                ) : (
                    <RailTile
                        label="Proficiency"
                        value={formatSigned(sheet.proficiency_bonus)}
                        onPress={onFourthTilePress}
                    />
                )}
            </View>

            <View style={styles.marksRow}>
                {sheet.conditions.map((condition) => (
                    <MarkButton
                        key={condition.key}
                        label={condition.name}
                        tone="bad"
                        aria-label={`${condition.name}, open status`}
                        opensDialog
                        onPress={onStatusPress}
                    />
                ))}
                {sheet.exhaustion_level > 0 ? (
                    <MarkButton
                        label={`Exhaustion ${sheet.exhaustion_level}`}
                        tone="bad"
                        aria-label={`Exhaustion ${sheet.exhaustion_level}, open status`}
                        opensDialog
                        onPress={onStatusPress}
                    />
                ) : null}
                {sheet.concentration ? (
                    <MarkButton
                        label={`Concentrating: ${sheet.concentration.name}`}
                        tone="conc"
                        aria-label={`Concentrating: ${sheet.concentration.name}, open ${sheet.concentration.name}`}
                        onPress={onConcentrationPress}
                    />
                ) : null}
                {sheet.inspiration ? (
                    <MarkButton
                        label="Inspired"
                        tone="ok"
                        aria-label="Inspired, open status"
                        opensDialog
                        onPress={onStatusPress}
                    />
                ) : null}
                <ConditionButton onPress={onStatusPress} />
                <RestButton onPress={onRestPress} />
            </View>
        </View>
    );
}

/** Above this system text size, the compact plate has no room for a status mark. */
const MAX_COMPACT_STATUS_FONT_SCALE = 1.3;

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

const BACK_TALL_HIT_SLOP: HitSlop = 6;
const BACK_COMPACT_HIT_SLOP: HitSlop = { top: 6, bottom: 6, left: 8, right: 8 };

/**
 * The back chevron returning to the character list. Uses `dismissTo` so it pops back when the list
 * is underneath and replaces with the list when opened from a direct link.
 */
function BackLink({ compact }: { compact: boolean }) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);
    const hitSlop = compact ? BACK_COMPACT_HIT_SLOP : BACK_TALL_HIT_SLOP;

    return (
        <Link href="/" dismissTo asChild>
            <Pressable
                role="link"
                aria-label="Back to characters"
                hitSlop={hitSlop}
                onPressIn={() => setPressed(true)}
                onPressOut={() => setPressed(false)}
                onFocus={(event) => setFocusVisible(isFocusVisible(event))}
                onBlur={() => setFocusVisible(false)}
                // Link's child can't take an array of styles.
                style={StyleSheet.flatten([
                    styles.iconButton,
                    compact && styles.iconButtonCompact,
                    pressed && styles.iconButtonPressed,
                    focusVisible && styles.plateFocusRing,
                ])}
            >
                <HitArea hitSlop={hitSlop} />
                <Svg
                    aria-hidden
                    width={16}
                    height={16}
                    viewBox="0 0 16 16"
                    fill="none"
                    strokeWidth={1.8}
                >
                    <Path d="M10 3 5 8l5 5" stroke={colors.onStructural} />
                </Svg>
            </Pressable>
        </Link>
    );
}

const MENU_HIT_SLOP: HitSlop = 6;

function MenuButton({ onPress }: { onPress?: () => void }) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);

    return (
        <Pressable
            role="button"
            aria-label="Sheet menu"
            aria-haspopup="dialog"
            aria-expanded={false}
            hitSlop={MENU_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.iconButton,
                pressed && styles.iconButtonPressed,
                focusVisible && styles.plateFocusRing,
            ]}
        >
            <HitArea hitSlop={MENU_HIT_SLOP} />
            <Svg
                aria-hidden
                width={16}
                height={16}
                viewBox="0 0 16 16"
                fill="none"
                strokeWidth={1.8}
            >
                <Circle cx={8} cy={3.2} r={1.1} stroke={colors.onStructural} />
                <Circle cx={8} cy={8} r={1.1} stroke={colors.onStructural} />
                <Circle cx={8} cy={12.8} r={1.1} stroke={colors.onStructural} />
            </Svg>
        </Pressable>
    );
}

const REST_HIT_SLOP: HitSlop = { top: 8, bottom: 8, left: 0, right: 0 };

function RestButton({ onPress }: { onPress?: () => void }) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);

    return (
        <Pressable
            role="button"
            hitSlop={REST_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.restButton,
                pressed && styles.restButtonPressed,
                focusVisible && styles.plateFocusRing,
            ]}
        >
            <HitArea hitSlop={REST_HIT_SLOP} />
            <Text numberOfLines={1} style={styles.restText}>
                Rest
            </Text>
        </Pressable>
    );
}

/** The most the compact plate's text grows. iOS goes past 3, which can't fit in one row. */
const MAX_COMPACT_TEXT_SCALE = 2;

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
            hitSlop={COMPACT_HP_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.compactHp,
                pressed && styles.compactHpPressed,
                focusVisible && styles.plateFocusRing,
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
    plate: {
        backgroundColor: colors.structural,
        paddingVertical: 13,
        paddingHorizontal: 14,
    },
    topRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
    },
    identity: {
        flex: 1,
        minWidth: 0,
    },
    name: {
        fontFamily: fonts.bold,
        fontSize: 17,
        letterSpacing: -0.34,
        color: colors.onStructural,
    },
    subtitle: {
        marginTop: 2,
        fontFamily: fonts.medium,
        fontSize: 12,
        color: colors.onStructural,
    },
    vitalsWrap: {
        marginTop: 13,
    },
    rail: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
    },
    marksRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        columnGap: 6,
        // 21 points keeps the 10-point vertical hit slop of wrapped mark rows from overlapping.
        rowGap: 21,
        marginTop: 12,
    },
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
    iconButton: {
        position: 'relative',
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    iconButtonCompact: {
        width: 28,
    },
    iconButtonPressed: {
        boxShadow: `inset 0 0 0 2px ${colors.onStructural}`,
    },
    restButton: {
        position: 'relative',
        marginLeft: 'auto',
        paddingVertical: 6,
        paddingHorizontal: 12,
        minWidth: 44,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.accent,
    },
    restButtonPressed: {
        boxShadow: `inset 0 0 0 2px ${colors.onAccent}`,
    },
    restText: {
        fontFamily: fonts.bold,
        fontSize: 12,
        lineHeight: 16,
        color: colors.onAccent,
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
    plateFocusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 3,
        outlineColor: colors.onStructural,
    },
});
