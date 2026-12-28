import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useSidePadding } from '@/hooks/use-side-padding';

/** The widest the content gets, in points. */
const MAX_CONTENT_WIDTH = 1020;
/** The least space left at each side of the content when the window is narrower. */
const GUTTER = 24;

type ContentColumnProps = {
    children?: ReactNode;
    style?: StyleProp<ViewStyle>;
};

/**
 * Centers its children in the column the wide layouts share, `min(1020, width - 48)` wide, so the
 * plate, the toolbar and the list line up without measuring the window. That's the width left between
 * any cutout or navigation bar at the sides.
 */
export function ContentColumn({ children, style }: ContentColumnProps) {
    const sidePadding = useSidePadding(GUTTER);
    const maxWidth = MAX_CONTENT_WIDTH + sidePadding.paddingLeft + sidePadding.paddingRight;

    return <View style={[styles.column, sidePadding, { maxWidth }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
    column: {
        width: '100%',
        alignSelf: 'center',
    },
});
