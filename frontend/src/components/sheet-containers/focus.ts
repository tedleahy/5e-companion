import { useEffect, useRef, type RefObject } from 'react';
import { AccessibilityInfo, Platform, type ViewInstance } from 'react-native';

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
    const dismissedRef = useRef(false);

    useEffect(() => {
        dismissedRef.current = false;
        return () => {
            // The browser gives focus back to what had it when a modal opened, which is the wrong control
            // if that was after a resize. It's only right to leave focus alone if the player moved it.
            const isLost = Platform.OS === 'web' && document.activeElement === document.body;
            // eslint-disable-next-line react-hooks/exhaustive-deps -- wants the opener as it is now
            if (dismissedRef.current || isLost) focusView(returnFocusTo?.current ?? null);
        };
    }, [returnFocusTo]);

    return () => {
        dismissedRef.current = true;
        onClose();
    };
}

/** Gives a view keyboard and screen reader focus. */
export function focusView(view: ViewInstance | null) {
    if (!view) return;
    if (Platform.OS === 'web') {
        (view as unknown as HTMLElement).focus({ preventScroll: true });
        return;
    }
    requestAnimationFrame(() => {
        // RN 0.88 ignores focus() on a View in Expo Go, but Android focuses one that gains this prop.
        view.setNativeProps({ hasTVPreferredFocus: true });
        requestAnimationFrame(() => view.setNativeProps({ hasTVPreferredFocus: false }));
        AccessibilityInfo.sendAccessibilityEvent(view, 'focus');
    });
}
