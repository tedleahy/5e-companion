import { createContext, use, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

/** What a control on the sheet can open. */
export type SurfaceName = 'hit-points' | 'money' | 'rest' | 'status';

/** The open surface, and which of its controls opened it when it has several. */
export type Opened = { surface: SurfaceName; control?: string };

/** Where a side panel goes, in points. */
export type PanelPlace = {
    /** From the panel's left edge to the edge of the window. */
    width: number;
    /** From the top of the sheet's plate. */
    top: number;
    /** What to keep clear at the right of its contents, such as a camera cutout. */
    endInset: number;
    /** Whether the sheet already ends above the keyboard. Unset means it doesn't. */
    aboveKeyboard?: boolean;
};

type SurfaceContextValue = {
    opened: Opened | null;
    open: (surface: SurfaceName, control?: string) => void;
    /** Goes on the control that opened the surface. */
    openerRef: (view: ViewInstance | null) => void;
    /** The control to focus when the surface closes. */
    returnFocusTo: RefObject<ViewInstance | null>;
    /** The scroller around the sheet's sections, which stays still as that control gets focus. */
    pageRef?: RefObject<ScrollViewInstance | null>;
    panel: PanelPlace;
};

/** The sheet's open surface. Outside a sheet nothing is open, and opening does nothing. */
export const SurfaceContext = createContext<SurfaceContextValue>({
    opened: null,
    open: () => {},
    openerRef: () => {},
    returnFocusTo: { current: null },
    panel: { width: 0, top: 0, endInset: 0 },
});

/**
 * Makes a modal wait for the one under it. After a resize both can open at once, and Android puts
 * whichever it happens to create last on top. A browser always opens them in order.
 */
export const ModalTurnContext = createContext<{
    canShow: boolean;
    onShownChange?: (isShown: boolean) => void;
}>({ canShow: true });

/**
 * Makes a control open a surface. While that surface is open, draw the control as pressed, and pressing
 * it again does nothing. It gets focus back when the surface closes, and so does any control that
 * replaces it with the same names.
 *
 * @param surface - What it opens.
 * @param control - Which control it is, when several open the same surface.
 * @param standsForAll - Whether it's the only control for the surface here, so it counts as the opener
 *   whichever one was pressed. Defaults to false.
 * @returns `expanded`, whether its surface is open, and `openerProps` for its `Pressable`.
 */
export function useOpener(surface: SurfaceName, control?: string, standsForAll = false) {
    const { opened, open, openerRef } = use(SurfaceContext);
    const expanded = opened?.surface === surface && (standsForAll || opened.control === control);

    return {
        expanded,
        openerProps: {
            ref: expanded ? openerRef : undefined,
            'aria-haspopup': 'dialog' as const,
            'aria-expanded': expanded,
            onPress: () => {
                if (!expanded) open(surface, control);
            },
        },
    };
}
