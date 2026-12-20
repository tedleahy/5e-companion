import { StyleSheet, Text, View } from 'react-native';

import type { SheetClass } from '@/api/character-sheet';
import { SecondaryButton } from '@/components/buttons';
import { Heading } from '@/components/heading';
import { colors, fonts, offsetShadow, typography } from '@/theme';

type LevelUpCardProps = {
    classes: SheetClass[];
    nextLevel: number;
};

/**
 * Where a level-up starts. The app doesn't track experience, so the card is always there for when
 * the player's table levels.
 *
 * @param props.classes - The character's classes, in the API's order.
 * @param props.nextLevel - The total level that leveling up leads to, across every class.
 */
export function LevelUpCard({ classes, nextLevel }: LevelUpCardProps) {
    const title = classes.map(({ name, level }) => `${name} ${level}`).join(' / ');

    return (
        <View testID="level-up-card" style={styles.card}>
            <View style={styles.head}>
                <Heading level={2} style={[typography.rowName, styles.title]}>
                    {title || 'No class yet'}
                </Heading>
                <Text style={[typography.rowSummary, styles.hint]}>
                    Level up when your table does
                </Text>
            </View>
            <Text style={styles.note}>
                Nothing on the sheet changes until you confirm the level-up.
            </Text>
            <SecondaryButton size="medium" label={`Level up to ${nextLevel}`} />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        paddingVertical: 10,
        paddingHorizontal: 11,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    head: {
        flexDirection: 'row',
        // Two classes or enlarged text drop the hint under the title.
        flexWrap: 'wrap',
        alignItems: 'baseline',
        columnGap: 8,
    },
    title: {
        color: colors.text,
    },
    hint: {
        marginLeft: 'auto',
        color: colors.dim,
    },
    note: {
        marginTop: 6,
        marginBottom: 12,
        fontFamily: fonts.medium,
        fontSize: 11.5,
        lineHeight: 16.7,
        color: colors.dim,
    },
});
