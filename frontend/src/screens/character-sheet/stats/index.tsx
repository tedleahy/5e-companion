import { StyleSheet, Text, View } from 'react-native';

import type { CharacterSheet, Rank } from '@/api/character-sheet';
import {
    formatSigned,
    passiveTiles,
    proficiencyValues,
    savingThrowRows,
} from '@/characters/display';
import { OverrideBadge } from '@/components/override-badge';
import { Block } from '@/components/sheet-blocks/block';
import { LabeledValues } from '@/components/sheet-blocks/labeled-values';
import { NumberTiles } from '@/components/sheet-blocks/number-tiles';
import { RankShape } from '@/components/sheet-blocks/rank-shape';
import { SkillRows } from '@/components/sheet-blocks/skill-rows';
import { colors, fonts } from '@/theme';

import { AbilityTiles } from './ability-tiles';

const LEGEND_RANKS: { rank: Rank | null; label: string }[] = [
    { rank: null, label: 'None' },
    { rank: 'half', label: 'Half' },
    { rank: 'proficient', label: 'Proficient' },
    { rank: 'expertise', label: 'Expertise' },
];

/**
 * The Stats tab: abilities, saving throws, skills with their rank legend and optional rule note,
 * passive scores, and proficiencies and languages.
 *
 * @param props.sheet - The character sheet to display.
 */
export function StatsTab({
    sheet: {
        proficiency_bonus,
        abilities,
        saving_throws,
        skills,
        skills_note,
        passives,
        proficiencies,
        languages,
    },
}: {
    sheet: CharacterSheet;
}) {
    const hasOverride =
        skills.some(({ bonus }) => bonus.override !== null) ||
        saving_throws.some(({ bonus }) => bonus.override !== null);

    return (
        <>
            <Block title="Abilities" note={`Proficiency ${formatSigned(proficiency_bonus)}`}>
                <AbilityTiles abilities={abilities} />
            </Block>
            <Block title="Saving throws">
                <SkillRows rows={savingThrowRows(saving_throws)} />
            </Block>
            <Block title="Skills">
                <SkillLegend hasOverride={hasOverride} />
                <SkillRows rows={skills} />
                {skills_note && (
                    <Text testID="skills-note" style={styles.note}>
                        {skills_note}
                    </Text>
                )}
            </Block>
            <Block title="Passive scores">
                <NumberTiles tiles={passiveTiles(passives)} />
            </Block>
            <Block title="Proficiencies and languages">
                <LabeledValues values={proficiencyValues(proficiencies, languages)} />
            </Block>
        </>
    );
}

function SkillLegend({ hasOverride }: { hasOverride: boolean }) {
    return (
        <View testID="skill-legend" style={styles.legend}>
            {LEGEND_RANKS.map(({ rank, label }) => (
                <View key={label} style={styles.legendItem}>
                    <RankShape rank={rank} />
                    <Text style={styles.legendText}>{label}</Text>
                </View>
            ))}
            {hasOverride && (
                <View style={styles.legendItem}>
                    <OverrideBadge />
                    <Text style={styles.legendText}>Set by you</Text>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    legend: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        rowGap: 5,
        columnGap: 13,
        marginTop: -2,
        marginBottom: 6,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    legendText: {
        fontFamily: fonts.medium,
        fontSize: 11,
        color: colors.dim,
    },
    note: {
        marginTop: 10,
        fontFamily: fonts.medium,
        fontSize: 11.5,
        lineHeight: 16.7,
        color: colors.dim,
    },
});
