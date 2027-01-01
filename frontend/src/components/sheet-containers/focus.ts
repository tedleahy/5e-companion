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
        setFollowsFocus(pageRef, false);
        return () => {
            // The browser gives focus back to what had it when a modal opened, which is the wrong control
            // if that was after a resize. It's only right to leave focus alone if the player moved it.
            const isLost = Platform.OS === 'web' && document.activeElement === document.body;
            // eslint-disable-next-line react-hooks/exhaustive-deps -- wants the opener as it is now
            const opener = dismissedRef.current || isLost ? returnFocusTo?.current : null;
            // Giving focus back lets the page go again afterwards.
            if (opener) focusView(opener, pageRef);
            else setFollowsFocus(pageRef, true);
        };
    }, [returnFocusTo, pageRef]);

    return () => {
        dismissedRef.current = true;
        onClose();
    };
}

/** Sets whether Android scrolls the page to what has focus in it. */
function setFollowsFocus(
    pageRef: RefObject<ScrollViewInstance | null> | undefined,
    follows: boolean,
) {
    if (Platform.OS !== 'web') pageRef?.current?.setNativeProps({ scrollsChildToFocus: follows });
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
        setFollowsFocus(pageRef, false);
        // RN 0.88 ignores focus() on a View in Expo Go, but Android focuses one that gains this prop.
        view.setNativeProps({ hasTVPreferredFocus: true });
        requestAnimationFrame(() => {
            view.setNativeProps({ hasTVPreferredFocus: false });
            setFollowsFocus(pageRef, true);
        });
        AccessibilityInfo.sendAccessibilityEvent(view, 'focus');
    });
}
