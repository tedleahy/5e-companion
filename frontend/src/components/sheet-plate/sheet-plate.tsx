import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { formatSigned, sheetSubtitle } from '@/characters/display';
import { CharacterToken } from '@/components/character-token';
import { isFocusVisible } from '@/components/focus-visible';
import { Heading, type HeadingLevel } from '@/components/heading';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { MarkButton } from '@/components/marks';
import { colors, dropShadow, fonts } from '@/theme';

import { ArmorRing } from './armor-ring';
import { ConditionButton } from './condition-button';
import { plateFocusRing } from './focus-ring';
import { BackLink, MenuButton } from './icon-buttons';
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
                        plateControl="status"
                        onPress={onStatusPress}
                    />
                ))}
                {sheet.exhaustion_level > 0 ? (
                    <MarkButton
                        label={`Exhaustion ${sheet.exhaustion_level}`}
                        tone="bad"
                        aria-label={`Exhaustion ${sheet.exhaustion_level}, open status`}
                        opensDialog
                        plateControl="status"
                        onPress={onStatusPress}
                    />
                ) : null}
                {sheet.concentration ? (
                    <MarkButton
                        label={`Concentrating: ${sheet.concentration.name}`}
                        tone="conc"
                        aria-label={`Concentrating: ${sheet.concentration.name}, open ${sheet.concentration.name}`}
                        plateControl="concentration"
                        onPress={onConcentrationPress}
                    />
                ) : null}
                {sheet.inspiration ? (
                    <MarkButton
                        label="Inspired"
                        tone="ok"
                        aria-label="Inspired, open status"
                        opensDialog
                        plateControl="status"
                        onPress={onStatusPress}
                    />
                ) : null}
                <ConditionButton onPress={onStatusPress} />
                <RestButton onPress={onRestPress} />
            </View>
        </View>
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
                focusVisible && plateFocusRing,
            ]}
        >
            <HitArea hitSlop={REST_HIT_SLOP} />
            <Text numberOfLines={1} style={styles.restText}>
                Rest
            </Text>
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
});
