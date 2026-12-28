import { StyleSheet, Text, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { sheetSubtitle } from '@/characters/display';
import { CharacterToken } from '@/components/character-token';
import { Heading, type HeadingLevel } from '@/components/heading';
import { useSidePadding } from '@/hooks/use-side-padding';
import { colors, dropShadow, fonts } from '@/theme';

import { BackLink, MenuButton } from './icon-buttons';
import { RestButton } from './rest-button';
import { StatRail } from './stat-rail';
import { StatusMarks } from './status-marks';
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
    const sidePadding = useSidePadding(14);

    return (
        <View
            testID={testID}
            style={[styles.plate, sidePadding, !attached && { boxShadow: dropShadow(5, 'accent') }]}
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

            <StatRail
                sheet={sheet}
                onArmorPress={onArmorPress}
                onInitiativePress={onInitiativePress}
                onSpeedPress={onSpeedPress}
                onFourthTilePress={onFourthTilePress}
                style={styles.rail}
            />

            <StatusMarks
                sheet={sheet}
                onConcentrationPress={onConcentrationPress}
                onStatusPress={onStatusPress}
                style={styles.marks}
            >
                <RestButton onPress={onRestPress} style={styles.rest} />
            </StatusMarks>
        </View>
    );
}

const styles = StyleSheet.create({
    plate: {
        backgroundColor: colors.structural,
        paddingVertical: 13,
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
        marginTop: 12,
    },
    marks: {
        marginTop: 12,
    },
    rest: {
        marginLeft: 'auto',
    },
});
