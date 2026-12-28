import { use } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

/**
 * Side padding that keeps a full-width band's contents clear of a camera cutout or a navigation bar
 * at the side of the screen, as on a phone held sideways. Put it on the contents, not around the band,
 * so that the band's background still reaches the edges of the window.
 *
 * @param base - The padding to have at each side anyway, in points. Defaults to none.
 * @returns A style with `paddingLeft` and `paddingRight`.
 */
export function useSidePadding(base = 0) {
    // Null outside the app's own provider, such as in a test of one component.
    const insets = use(SafeAreaInsetsContext);
    return { paddingLeft: base + (insets?.left ?? 0), paddingRight: base + (insets?.right ?? 0) };
}
