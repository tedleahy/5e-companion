import { StyleSheet, View } from 'react-native';

import { Heading } from '@/components/heading';
import { BackLink } from '@/components/sheet-plate/icon-buttons';
import { colors, dropShadow, typography } from '@/theme';

/**
 * The structural plate across the top of a sheet that hasn't loaded, with the tall plate's Back
 * link and a title.
 *
 * @param props.title - The heading beside Back, such as `Character` while the sheet loads.
 */
export function Plate({ title }: { title: string }) {
    return (
        <View style={styles.plate}>
            <BackLink compact={false} />
            <Heading level={1} numberOfLines={1} style={[typography.nameDesktop, styles.title]}>
                {title}
            </Heading>
        </View>
    );
}

const styles = StyleSheet.create({
    plate: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        paddingVertical: 13,
        paddingHorizontal: 14,
        backgroundColor: colors.structural,
        boxShadow: dropShadow(5, 'accent'),
    },
    title: {
        flex: 1,
        minWidth: 0,
        color: colors.onStructural,
    },
});
