import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, offsetShadow, typography } from '@/theme';

import { Heading, type HeadingLevel } from './heading';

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
            <View style={styles.head}>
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

/** The dim label that starts a cluster of rows in a block, such as `Bonus action`. */
export function GroupLabel({ children }: { children: string }) {
    return <Text style={[typography.groupLabel, styles.groupLabel]}>{children}</Text>;
}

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
        marginBottom: 9,
    },
    title: {
        color: colors.structural,
    },
    note: {
        marginLeft: 'auto',
        color: colors.dim,
    },
    groupLabel: {
        marginTop: 11,
        color: colors.dim,
    },
});
