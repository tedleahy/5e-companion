import { Link } from 'expo-router';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CharacterSummary } from '@/api/characters';
import { hitPoints, subtitle } from '@/characters/display';
import { CharacterToken } from '@/components/character-token';
import { HitPoints } from '@/components/hit-points';
import { LevelBlock } from '@/components/level-block';
import { PrintPressable } from '@/components/print-pressable';
import { colors } from '@/theme';

import { useCardScale } from './card-scale';

type CharacterCardProps = {
    character: CharacterSummary;
    style?: StyleProp<ViewStyle>;
};

/**
 * One character in the list. The whole card is a single link to the sheet, named by everything on
 * it: the token beside the name, the level block at the top right, and the hit points across the
 * bottom.
 * Native screen readers receive the summary on the card itself because they group its descendants.
 * On the web the card's contents name the link, so it has no label.
 *
 * @param props.character - The character whose identity, level, and hit points to show.
 * @param props.style - Additional styles for the card surface and its layout.
 */
export function CharacterCard({ character, style }: CharacterCardProps) {
    const scale = useCardScale();
    const characterSubtitle = subtitle(character);
    const points = hitPoints(character.hit_points);
    const label =
        Platform.OS === 'web'
            ? undefined
            : [
                  character.name,
                  characterSubtitle,
                  character.total_level > 0 ? `Level ${character.total_level}` : 'Level not set',
                  `${points.line.current ?? ''}${points.line.rest}`,
              ].join('. ');

    return (
        <Link href={{ pathname: '/characters/[id]', params: { id: character.id } }} asChild>
            <PrintPressable
                depth={5}
                role="link"
                aria-label={label}
                // Link's child can't take an array of styles.
                style={StyleSheet.flatten([styles.card, scale.wide && styles.wideCard, style])}
            >
                <CharacterToken name={character.name} size={scale.tokenSize} />
                <View style={styles.details}>
                    <View style={styles.summary}>
                        <View style={styles.identity}>
                            <Text style={[scale.name, styles.name]}>{character.name}</Text>
                            <Text style={[scale.subtitle, styles.subtitle]}>
                                {characterSubtitle}
                            </Text>
                        </View>
                        <View style={styles.level}>
                            <LevelBlock
                                level={character.total_level}
                                large={scale.largeLevelLabel}
                            />
                        </View>
                    </View>
                    <HitPoints display={points} />
                </View>
            </PrintPressable>
        </Link>
    );
}

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingVertical: 11,
        paddingHorizontal: 12,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    wideCard: {
        gap: 16,
        paddingVertical: 14,
        paddingHorizontal: 18,
    },
    details: {
        flex: 1,
        minWidth: 0,
    },
    summary: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 13,
    },
    identity: {
        flex: 1,
        minWidth: 0,
    },
    name: {
        color: colors.text,
    },
    subtitle: {
        marginTop: 2,
        marginBottom: 8,
        color: colors.dim,
    },
    level: {
        marginBottom: 8,
    },
});
