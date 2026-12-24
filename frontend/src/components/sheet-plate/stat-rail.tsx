import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { formatSigned } from '@/characters/display';

import { ArmorRing } from './armor-ring';
import { RailTile } from './rail-tile';

type StatRailProps = {
    sheet: CharacterSheet;
    onArmorPress?: () => void;
    onInitiativePress?: () => void;
    onSpeedPress?: () => void;
    onFourthTilePress?: () => void;
    style?: StyleProp<ViewStyle>;
    tileStyle?: StyleProp<ViewStyle>;
};

/**
 * The armor class ring and stat tiles on the tall plates: Initiative, Speed, then Spell save, or
 * Proficiency for a character with no spellcasting.
 *
 * @param props.sheet - The character whose numbers to show.
 * @param props.onArmorPress - Runs when the armor class ring is pressed.
 * @param props.onInitiativePress - Runs when the Initiative tile is pressed.
 * @param props.onSpeedPress - Runs when the Speed tile is pressed.
 * @param props.onFourthTilePress - Runs when the Spell save or Proficiency tile is pressed.
 * @param props.style - Where the rail goes on its plate.
 * @param props.tileStyle - How wide the tiles are. They share the rail's width equally by default.
 */
export function StatRail({
    sheet,
    onArmorPress,
    onInitiativePress,
    onSpeedPress,
    onFourthTilePress,
    style,
    tileStyle,
}: StatRailProps) {
    const primaryCasting = sheet.spellcasting[0] ?? null;

    return (
        <View style={[styles.rail, style]}>
            <ArmorRing
                value={sheet.armor_class.value}
                overridden={sheet.armor_class.override !== null}
                onPress={onArmorPress}
            />
            <RailTile
                style={tileStyle}
                label="Initiative"
                value={formatSigned(sheet.initiative.value)}
                overridden={sheet.initiative.override !== null}
                onPress={onInitiativePress}
            />
            <RailTile
                style={tileStyle}
                label="Speed"
                value={sheet.speed.value !== null ? String(sheet.speed.value) : null}
                overridden={sheet.speed.override !== null}
                onPress={onSpeedPress}
            />
            {primaryCasting ? (
                <RailTile
                    style={tileStyle}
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
                    style={tileStyle}
                    label="Proficiency"
                    value={formatSigned(sheet.proficiency_bonus)}
                    onPress={onFourthTilePress}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    rail: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
});
