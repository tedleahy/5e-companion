import { StyleSheet, View } from 'react-native';

import type { Rank } from '@/api/character-sheet';
import { colors } from '@/theme';

/**
 * A 12-point square whose fill shows proficiency by shape, never by color alone: empty for none,
 * the left half for half, full for proficient, and a smaller square inside for expertise. Hidden
 * from screen readers, so the text beside it has to say the rank.
 *
 * @param props.rank - The rank to draw, or null for none.
 */
export function RankShape({ rank }: { rank: Rank | null }) {
    return (
        <View aria-hidden testID="rank-shape" style={styles.shape}>
            {rank && <View testID="rank-fill" style={[styles.fill, FILLS[rank]]} />}
        </View>
    );
}

const styles = StyleSheet.create({
    shape: {
        width: 12,
        height: 12,
        borderWidth: 1.5,
        borderColor: colors.structural,
    },
    fill: {
        backgroundColor: colors.structural,
    },
    half: {
        left: 0,
        width: '50%',
        height: '100%',
    },
    proficient: {
        width: '100%',
        height: '100%',
    },
    expertise: {
        margin: 1.5,
        width: 6,
        height: 6,
    },
});

const FILLS = { half: styles.half, proficient: styles.proficient, expertise: styles.expertise };
