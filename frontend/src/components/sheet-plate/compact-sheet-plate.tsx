import { StyleSheet, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { firstName } from '@/characters/display';
import { Heading, type HeadingLevel } from '@/components/heading';
import { useSidePadding } from '@/hooks/use-side-padding';
import { colors, dropShadow, fonts } from '@/theme';

import { ArmorRing } from './armor-ring';
import { CompactStatusMark } from './compact-status-mark';
import { BackLink } from './icon-buttons';
import { VitalsCutout } from './vitals-cutout';

/** The most the name grows. iOS goes past 3, which can't fit in one row. */
const MAX_NAME_SCALE = 2;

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
    const sidePadding = useSidePadding(12);

    return (
        <View
            testID={testID}
            style={[
                styles.compactPlate,
                sidePadding,
                !attached && { boxShadow: dropShadow(5, 'accent') },
            ]}
        >
            <BackLink compact />
            <Heading
                level={headingLevel}
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_NAME_SCALE}
                style={styles.compactName}
            >
                {firstName(sheet.name)}
            </Heading>
            <CompactStatusMark
                sheet={sheet}
                onConcentrationPress={onConcentrationPress}
                onStatusPress={onStatusPress}
            />
            <VitalsCutout hitPoints={sheet.hit_points} size="compact" onPress={onVitalsPress} />
            <ArmorRing
                value={sheet.armor_class.value}
                overridden={sheet.armor_class.override !== null}
                size="compact"
                onPress={onArmorPress}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    compactPlate: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        paddingVertical: 9,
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
});
