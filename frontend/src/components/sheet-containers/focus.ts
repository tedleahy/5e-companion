import { use, useEffect, useRef, type RefObject } from 'react';
import {
    AccessibilityInfo,
    Platform,
    type ScrollViewInstance,
    type ViewInstance,
} from 'react-native';

import { SurfaceContext } from './surface-context';

/**
 * Gives focus back when a surface closes. Choosing a tab closes a panel too, and focus stays on the
 * tab then.
 *
 * @param returnFocusTo - What gets focus, as it is once the surface has closed.
 * @param onClose - Closes the surface.
 * @returns What to call when the player closes it from inside, or with Back.
 */
export function useReturnFocus(
    returnFocusTo: RefObject<ViewInstance | null> | undefined,
    onClose: () => void,
) {
    const { pageRef } = use(SurfaceContext);
    const dismissedRef = useRef(false);

    useEffect(() => {
        dismissedRef.current = false;
        // The first key pressed in a modal makes Android focus something in the page behind it too.
        const page = pageRef?.current;
        if (page) openSurfaces.set(page, (openSurfaces.get(page) ?? 0) + 1);
        setFollowsFocus(page, false);
        return () => {
            if (page) openSurfaces.set(page, (openSurfaces.get(page) ?? 0) - 1);
            // The browser gives focus back to what had it when a modal opened, which is the wrong control
            // if that was after a resize. It's only right to leave focus alone if the player moved it.
            const isLost = Platform.OS === 'web' && document.activeElement === document.body;
            // eslint-disable-next-line react-hooks/exhaustive-deps -- wants the opener as it is now
            const opener = dismissedRef.current || isLost ? returnFocusTo?.current : null;
            // Giving focus back lets the page go again afterwards.
            if (opener) focusView(opener, pageRef);
            else setFollowsFocus(page, true);
        };
    }, [returnFocusTo, pageRef]);

    return () => {
        dismissedRef.current = true;
        onClose();
    };
}

/** How many surfaces are open over each page. Closing a roll over Rest leaves one. */
const openSurfaces = new WeakMap<ScrollViewInstance, number>();

/** Sets whether Android scrolls a page to what has focus in it, which it never does behind a surface. */
function setFollowsFocus(page: ScrollViewInstance | null | undefined, follows: boolean) {
    if (Platform.OS === 'web') return;
    page?.setNativeProps({ scrollsChildToFocus: follows && !openSurfaces.get(page) });
}

/**
 * Gives a view keyboard and screen reader focus.
 *
 * @param view - What gets focus, or null to do nothing.
 * @param pageRef - A scroller around the view to keep still. Android would scroll the nearest scroller
 *   inside it into view, not the view itself. On a phone that's the whole section, so the page jumps.
 */
export function focusView(
    view: ViewInstance | null,
    pageRef?: RefObject<ScrollViewInstance | null>,
) {
    if (!view) return;
    if (Platform.OS === 'web') {
        (view as unknown as HTMLElement).focus({ preventScroll: pageRef !== undefined });
        return;
    }
    requestAnimationFrame(() => {
        setFollowsFocus(pageRef?.current, false);
        // RN 0.88 ignores focus() on a View in Expo Go, but Android focuses one that gains this prop.
        view.setNativeProps({ hasTVPreferredFocus: true });
        requestAnimationFrame(() => {
            view.setNativeProps({ hasTVPreferredFocus: false });
            setFollowsFocus(pageRef?.current, true);
        });
        AccessibilityInfo.sendAccessibilityEvent(view, 'focus');
    });
}
