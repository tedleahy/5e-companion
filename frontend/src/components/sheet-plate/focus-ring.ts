import type { ViewStyle } from 'react-native';

import { colors } from '@/theme';

/** The light keyboard focus ring for controls that sit on the structural plate ink. */
export const plateFocusRing: ViewStyle = {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineOffset: 3,
    outlineColor: colors.onStructural,
};
