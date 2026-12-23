import { StyleSheet } from 'react-native';

import { colors } from '@/theme';

/**
 * The keyboard focus outline drawn just outside a control. Pick the ink the control sits on: the
 * light `plate` ring on the structural plate, and the dark `card` ring on paper and cards.
 */
export const focusRings = StyleSheet.create({
    plate: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 3,
        outlineColor: colors.onStructural,
    },
    card: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 3,
        outlineColor: colors.structural,
    },
});
