import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { DerivedValue, Rank } from '@/api/character-sheet';
import { formatSigned } from '@/characters/display';
import { InsetPressable } from '@/components/inset-pressable';
import { OverrideBadge } from '@/components/override-badge';
import { colors, fonts } from '@/theme';

import { RankShape } from './rank-shape';

/**
 * One skill or saving throw. A `Skill` from the API already has this shape, and `savingThrowRows`
 * gives it to saving throws.
 */
export type SkillRowData = {
    /** Unique among the rows. */
    key: string;
    name: string;
    rank: Rank | null;
    bonus: DerivedValue;
};

/**
 * The narrowest two-column blocks, in points, whose rows fit "Investigation" and "+40", the widest
 * two-digit bonus: with the badge beside the bonus, and with the usual space before the name.
 */
const BADGE_BESIDE_WIDTH = 334;
const NAME_SPACE_WIDTH = 278;

/**
 * Skills or saving throws in two columns, read across. Each opens its own detail. Enlarged text
 * gets one column, because "Investigation" no longer fits in half the width. A narrow block puts an
 * override's badge under its bonus, and the narrowest also brings names closer to their ranks.
 *
 * @param props.rows - The rows to show, in order.
 */
export function SkillRows({ rows }: { rows: SkillRowData[] }) {
    const columns = useWindowDimensions().fontScale > 1 ? 1 : 2;
    const [width, setWidth] = useState<number | null>(null);
    const isNarrowerThan = (limit: number) => columns === 2 && width !== null && width < limit;

    return (
        <View
            testID="skill-rows"
            onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
            style={styles.grid}
        >
            {rows.map((row, index) => (
                <SkillRow
                    key={row.key}
                    row={row}
                    fullWidth={columns === 1}
                    badgeBelow={isNarrowerThan(BADGE_BESIDE_WIDTH)}
                    tight={isNarrowerThan(NAME_SPACE_WIDTH)}
                    ruled={index >= columns}
                />
            ))}
        </View>
    );
}

const RANK_NAMES: Record<Rank, string> = {
    half: 'half proficient',
    proficient: 'proficient',
    expertise: 'expertise',
};

function SkillRow({
    row: { name, rank, bonus },
    fullWidth,
    badgeBelow,
    tight,
    ruled,
}: {
    row: SkillRowData;
    fullWidth: boolean;
    badgeBelow: boolean;
    tight: boolean;
    ruled: boolean;
}) {
    const value = formatSigned(bonus.value);
    const overridden = bonus.override !== null;
    const accessibleName = [
        `${name} ${value ?? 'not set'}`,
        rank ? RANK_NAMES[rank] : 'not proficient',
        overridden && 'set by you',
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <InsetPressable
            aria-label={accessibleName}
            style={[styles.row, fullWidth && styles.fullWidth, ruled && styles.ruled]}
        >
            <RankShape rank={rank} />
            <Text style={[styles.name, tight && styles.tightName]}>{name}</Text>
            <View style={[styles.values, overridden && badgeBelow && styles.valuesStacked]}>
                <Text style={[styles.bonus, value === null && styles.unset]}>{value ?? '–'}</Text>
                {overridden && <OverrideBadge />}
            </View>
        </InsetPressable>
    );
}

const styles = StyleSheet.create({
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: 14,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        // Only the longest names come this close to their bonus. The name adds more on its left.
        gap: 3,
        minHeight: 44,
        // Too wide for three in a line, and growing evenly makes two equal columns.
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: '40%',
    },
    fullWidth: {
        flexBasis: '100%',
    },
    ruled: {
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    name: {
        flex: 1,
        marginLeft: 5,
        fontFamily: fonts.medium,
        fontSize: 13,
        color: colors.text,
    },
    tightName: {
        marginLeft: 0,
    },
    values: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    valuesStacked: {
        flexDirection: 'column',
        gap: 1,
    },
    bonus: {
        fontFamily: fonts.bold,
        fontSize: 14,
        color: colors.structural,
    },
    unset: {
        color: colors.dim,
    },
});
