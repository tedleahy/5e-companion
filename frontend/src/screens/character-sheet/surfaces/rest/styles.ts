import { StyleSheet } from 'react-native';

import { colors, fonts } from '@/theme';

/** What several of Rest's blocks share. */
export const restStyles = StyleSheet.create({
    /** A sentence under a control. */
    note: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 16.5, color: colors.dim },
});
