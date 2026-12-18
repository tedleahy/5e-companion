import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Heading, type HeadingLevel } from '@/components/heading';
import { colors, offsetShadow, typography } from '@/theme';

type BlockProps = {
    title: string;
    note?: string;
    headingLevel?: HeadingLevel;
    children?: ReactNode;
};

/**
 * The card around every group of content on a tab.
 *
 * @param props.title - The block's heading, such as `Resources`.
 * @param props.note - A dim hint or count at the heading's right, such as `1 of 3`.
 * @param props.headingLevel - The heading's depth. Defaults to 2, under the character's name.
 * @param props.children - The block's rows.
 */
export function Block({ title, note, headingLevel = 2, children }: BlockProps) {
    return (
        <View testID="block" style={styles.block}>
            <View testID="block-head" style={styles.head}>
                <Heading level={headingLevel} style={[typography.blockTitle, styles.title]}>
                    {title}
                </Heading>
                {note !== undefined && (
                    <Text style={[typography.blockNote, styles.note]}>{note}</Text>
                )}
            </View>
            {children}
        </View>
    );
}

/**
 * The dim label that starts a cluster of rows in a block, such as `Bonus action`.
 *
 * @param props.first - Whether it comes right after the block's title, which leaves space of its
 *   own.
 * @param props.children - The label's text.
 */
export function GroupLabel({ first = false, children }: { first?: boolean; children: string }) {
    return (
        <Text style={[typography.groupLabel, styles.groupLabel, first && styles.firstLabel]}>
            {children}
        </Text>
    );
}

/** Space under a block's title, and above a group label, in points. */
const TITLE_GAP = 9;
const GROUP_GAP = 11;

const styles = StyleSheet.create({
    block: {
        paddingVertical: 11,
        paddingHorizontal: 12,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    head: {
        flexDirection: 'row',
        // Enlarged text drops the note under the title instead of squeezing both.
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 8,
        marginBottom: TITLE_GAP,
    },
    title: {
        color: colors.structural,
    },
    note: {
        marginLeft: 'auto',
        color: colors.dim,
    },
    groupLabel: {
        marginTop: GROUP_GAP,
        color: colors.dim,
    },
    firstLabel: {
        marginTop: GROUP_GAP - TITLE_GAP,
    },
});
