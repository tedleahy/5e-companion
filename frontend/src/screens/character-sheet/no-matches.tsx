import { StyleSheet, Text, View } from 'react-native';

import { SearchResultsStatus } from '@/components/search-results-status';
import { colors, offsetShadow, typography } from '@/theme';

/**
 * Says when a find field on a sheet tab matches nothing, in a card where the results would be, and
 * tells screen readers. Keep it mounted under the field while the field shows, because the web
 * reads a live region's changes but not one that appears with its text.
 *
 * @param props.message - What matched nothing, such as `No items match “rope”`, or null while
 *   something matches.
 */
export function NoMatches({ message }: { message: string | null }) {
    return (
        <>
            <SearchResultsStatus message={message} />
            {message !== null && (
                <View style={styles.card}>
                    <Text style={[typography.body, styles.text]}>{message}</Text>
                </View>
            )}
        </>
    );
}

const styles = StyleSheet.create({
    card: {
        paddingVertical: 11,
        paddingHorizontal: 12,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    text: {
        color: colors.dim,
    },
});
