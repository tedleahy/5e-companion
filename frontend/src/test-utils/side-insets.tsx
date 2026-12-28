import type { ReactElement } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import type { Element } from './sheet-queries';

/** What covers the sides of a phone held sideways, in points: a camera cutout and a navigation bar. */
export const SIDE_INSETS = { top: 0, right: 48, bottom: 0, left: 24 };

/** Renders `ui` on a screen with `SIDE_INSETS`. */
export function withSideInsets(ui: ReactElement) {
    return (
        <SafeAreaInsetsContext.Provider value={SIDE_INSETS}>{ui}</SafeAreaInsetsContext.Provider>
    );
}

/**
 * How far padding holds an element in from the sides of the window, in points. It adds up everything
 * around the element, native safe area views included, but not the element's own padding.
 */
export function spaceBeside(element: Element) {
    const space = { left: 0, right: 0 };
    for (let outer = element.parent; outer; outer = outer.parent) {
        const style = StyleSheet.flatten(outer.props.style as ViewStyle) ?? {};
        const both = style.paddingHorizontal ?? style.padding ?? 0;
        space.left += Number(style.paddingLeft ?? both);
        space.right += Number(style.paddingRight ?? both);
        // Only a native safe area view has this. Its edges are off or added to its padding.
        if (outer.props.edges?.left === 'additive') space.left += SIDE_INSETS.left;
        if (outer.props.edges?.right === 'additive') space.right += SIDE_INSETS.right;
    }
    return space;
}
