import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react';
import { Dimensions, Platform, type ViewInstance } from 'react-native';

import { FOCUS_CLEARANCE } from './columns';
import { scrollForResize } from './section-scroll';

/**
 * How long after a resize to keep the control in view, in milliseconds. Going back to a section's
 * place can shrink or grow a phone's plate, which moves what's under it a few frames later.
 */
const SETTLE_TIME = 100;

type FocusInViewOptions = {
    bodyRef: RefObject<ViewInstance | null>;
    headerRef: RefObject<ViewInstance | null>;
};

/**
 * Keeps the control with keyboard focus in view as the window is resized, on the web. A new size can
 * push it past the end of its scroller, which then scrolls just far enough to show it. A control that
 * the player had already scrolled out of view stays there.
 *
 * Call it after `useSectionScroll`, in a component that renders on every resize. That way it has the
 * last word on where a scroller goes.
 *
 * @param options.bodyRef - What holds the controls to look after.
 * @param options.headerRef - The plate and tabs, which cover the top of a phone's scroller.
 */
export function useFocusInView({ bodyRef, headerRef }: FocusInViewOptions) {
    // Whether the focused control was in view when last checked. It isn't checked during a resize, so
    // that it still says how things were before.
    const wasInView = useRef(false);
    const isResizing = useRef(false);
    const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

    const check = useEffectEvent(() => {
        const focused = findFocused(bodyRef.current, headerRef.current);
        wasInView.current = focused !== null && distanceToShow(focused.control, focused.view) === 0;
    });

    useEffect(() => {
        const page = Platform.OS === 'web' ? globalThis.document : undefined;
        if (!page) return;

        const checkUnlessResizing = () => {
            if (!isResizing.current) check();
        };
        page.addEventListener('focusin', checkUnlessResizing);
        // Scroll events don't bubble, but the page still sees them on their way down.
        page.addEventListener('scroll', checkUnlessResizing, true);
        // React Native Web sends this before the browser reports any scrolling the resize caused.
        const subscription = Dimensions.addEventListener('change', () => {
            isResizing.current = true;
        });

        return () => {
            page.removeEventListener('focusin', checkUnlessResizing);
            page.removeEventListener('scroll', checkUnlessResizing, true);
            subscription.remove();
            clearTimeout(settleTimer.current);
        };
    }, []);

    // After every render, because a resize and the plate's reply to it are separate ones.
    useLayoutEffect(() => {
        if (!isResizing.current) return;

        const focused = findFocused(bodyRef.current, headerRef.current);
        if (focused && wasInView.current) {
            const distance = distanceToShow(focused.control, focused.view);
            const { scroller } = focused;
            if (distance !== 0) scrollForResize(scroller, scroller.scrollTop + distance);
        }

        clearTimeout(settleTimer.current);
        settleTimer.current = setTimeout(() => {
            isResizing.current = false;
            check();
        }, SETTLE_TIME);
    });
}

type Span = { top: number; bottom: number };

/**
 * How far to scroll down to bring a control into view, in points. Negative is up, and 0 means all of
 * it is showing. It leaves the same space beside the control as a browser does.
 *
 * @param control - The control's top and bottom edges.
 * @param view - The edges of the part of the scroller that shows, on the same scale.
 */
export function distanceToShow(control: Span, view: Span): number {
    // Edges can fall between pixels.
    const isShowing = control.top >= view.top - 1 && control.bottom <= view.bottom + 1;
    if (isShowing) return 0;

    const toTop = control.top - FOCUS_CLEARANCE - view.top;
    if (control.top < view.top) return toTop;

    // One too tall for the view shows its top.
    return Math.min(toTop, control.bottom + FOCUS_CLEARANCE - view.bottom);
}

/**
 * Finds the control with keyboard focus and the scroller it's in, or null without both.
 *
 * @param bodyView - What the control has to be inside.
 * @param headerView - What covers the top of the scroller, if it's in front of it.
 */
function findFocused(bodyView: ViewInstance | null, headerView: ViewInstance | null) {
    const body = bodyView as unknown as Element | null;
    const header = headerView as unknown as Element | null;
    const focused = globalThis.document?.activeElement;
    // The body takes focus itself when Try again goes, and has no place to keep.
    if (!header || !focused || focused === body || !body?.contains(focused)) return null;
    // A click focuses a button too, but shows no ring to keep track of.
    if (!focused.matches(':focus-visible')) return null;

    const scroller = findScroller(focused);
    if (!scroller) return null;

    const { top } = scroller.getBoundingClientRect();
    return {
        control: focused.getBoundingClientRect(),
        scroller,
        view: {
            top: Math.max(top, header.getBoundingClientRect().bottom),
            bottom: top + scroller.clientHeight,
        },
    };
}

/** The closest element around a control that scrolls vertically: its column, or a phone's page. */
function findScroller(control: Element): Element | null {
    let element = control.parentElement;
    while (element && !/auto|scroll/.test(getComputedStyle(element).overflowY)) {
        element = element.parentElement;
    }
    return element;
}
