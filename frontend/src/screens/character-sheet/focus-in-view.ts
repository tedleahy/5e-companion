import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react';
import { Dimensions, Platform, type ViewInstance } from 'react-native';

import { FOCUS_CLEARANCE } from './columns';
import { hasPlayerScrolled, hasUnreportedSize, scrollForResize } from './section-scroll';

/**
 * How long after a resize to keep the control in view, in milliseconds. Going back to a section's
 * place can shrink or grow a phone's plate, which moves what's under it a few frames later.
 */
const SETTLE_TIME = 100;

/** The control with keyboard focus, when last looked at. */
type LastSeen = {
    control: Element;
    /** What scrolls it. */
    scroller: Element;
    /** How far down that was, in points. */
    scrollTop: number;
    inView: boolean;
};

type FocusInViewOptions = {
    bodyRef: RefObject<ViewInstance | null>;
    headerRef: RefObject<ViewInstance | null>;
    minCorrection: number;
};

/**
 * Keeps the control with keyboard focus in view as the window is resized, on the web. A new size can
 * push it past the end of its scroller, which then scrolls just far enough to show it. A control that
 * the player had already scrolled out of view stays there, and scrolling or moving focus during a
 * resize puts them back in charge.
 *
 * Call it after `useSectionScroll`, in a component that renders on every resize. That way it has the
 * last word on where a scroller goes.
 *
 * @param options.bodyRef - What holds the controls to look after.
 * @param options.headerRef - The plate and tabs, which cover the top of a phone's scroller.
 * @param options.minCorrection - The least to scroll to when it has to scroll at all, in points. A
 *   compact plate would grow back above this, and could hide the control again.
 */
export function useFocusInView({ bodyRef, headerRef, minCorrection }: FocusInViewOptions) {
    const lastSeen = useRef<LastSeen | null>(null);
    // `resized` is from the browser telling of a new size until React has rendered it, and `settling`
    // is for a while after that.
    const phase = useRef<'steady' | 'resized' | 'settling'>('steady');
    // Where the control's scroller was before any correction for this size, in points. Corrections are
    // measured from here, so that one made under a tall plate shrinks when the plate does.
    const start = useRef<{ scroller: Element; scrollTop: number } | null>(null);
    const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

    const look = useEffectEvent(() => {
        const focused = findFocused(bodyRef.current, headerRef.current);
        lastSeen.current = focused && {
            control: focused.control,
            scroller: focused.scroller,
            scrollTop: focused.scroller.scrollTop,
            inView: distanceToShow(focused.span, focused.view) === 0,
        };
    });

    // Focus or scrolling that React Native Web hasn't had time to report before a new size.
    const lookBeforeResize = useEffectEvent(() => {
        const seen = lastSeen.current;
        const focused = findFocused(bodyRef.current, headerRef.current);
        const isStale =
            focused?.control !== seen?.control ||
            (seen !== null && hasPlayerScrolled(seen.scroller, seen.scrollTop));
        if (isStale) look();
        else if (seen) seen.scrollTop = seen.scroller.scrollTop;
    });

    useEffect(() => {
        const page = Platform.OS === 'web' ? globalThis.document : undefined;
        if (!page) return;

        const isBetweenSizes = () => phase.current === 'resized' || hasUnreportedSize();

        const handleFocus = () => {
            // React moves focus itself while it renders a new size, and that carries on from before.
            if (isBetweenSizes()) return;
            phase.current = 'steady';
            look();
        };
        const handleScroll = ({ target }: Event) => {
            if (isBetweenSizes()) return;
            if (phase.current === 'settling') {
                const seen = lastSeen.current;
                const isPlayer =
                    target === seen?.scroller && hasPlayerScrolled(seen.scroller, seen.scrollTop);
                if (!isPlayer) return;
                phase.current = 'steady';
            }
            look();
        };
        page.addEventListener('focusin', handleFocus);
        // Scroll events don't bubble, but the page still sees them on their way down.
        page.addEventListener('scroll', handleScroll, true);
        const subscription = Dimensions.addEventListener('change', () => {
            phase.current = 'resized';
            start.current = null;
            clearTimeout(settleTimer.current);
            lookBeforeResize();
        });

        return () => {
            page.removeEventListener('focusin', handleFocus);
            page.removeEventListener('scroll', handleScroll, true);
            subscription.remove();
            clearTimeout(settleTimer.current);
        };
    }, []);

    // After every render, because a resize and the plate's reply to it are separate ones.
    useLayoutEffect(() => {
        if (Platform.OS !== 'web') return;
        if (phase.current === 'steady') {
            // The plate can have changed size over the control.
            if (!hasUnreportedSize()) look();
            return;
        }
        phase.current = 'settling';

        const wasInView = lastSeen.current?.inView ?? false;
        const focused = findFocused(bodyRef.current, headerRef.current);
        if (focused && wasInView) {
            if (start.current?.scroller !== focused.scroller) {
                start.current = {
                    scroller: focused.scroller,
                    scrollTop: focused.scroller.scrollTop,
                };
            }
            showFrom(start.current.scrollTop, focused, minCorrection);
        }
        lastSeen.current = focused && {
            control: focused.control,
            scroller: focused.scroller,
            scrollTop: focused.scroller.scrollTop,
            // Even if there wasn't enough room to show it, so that a later size with room does.
            inView: wasInView,
        };

        clearTimeout(settleTimer.current);
        settleTimer.current = setTimeout(() => {
            if (hasUnreportedSize()) return;
            phase.current = 'steady';
            // The new size can also have brought it into view.
            if (!lastSeen.current?.inView) look();
        }, SETTLE_TIME);
    });
}

/**
 * Scrolls just far enough from a starting point to show a control, or back there if it shows from it.
 *
 * @param startsAt - The starting point, in points. The scroller may be somewhere else by now.
 * @param focused - The control and its scroller, as they are now.
 * @param minCorrection - The least to scroll to, unless it can stay at the starting point.
 */
function showFrom(startsAt: number, focused: Focused, minCorrection: number) {
    const { scroller, span, view } = focused;
    const moved = scroller.scrollTop - startsAt;
    const distance = distanceToShow({ top: span.top + moved, bottom: span.bottom + moved }, view);
    if (moved === 0 && distance === 0) return;

    const target = Math.max(startsAt + distance, minCorrection);
    if (target !== scroller.scrollTop) scrollForResize(scroller, target);
}

type Span = { top: number; bottom: number };

type Focused = {
    control: Element;
    /** The control's edges. */
    span: Span;
    scroller: Element;
    /** The edges of the part of the scroller that shows. */
    view: Span;
};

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
function findFocused(
    bodyView: ViewInstance | null,
    headerView: ViewInstance | null,
): Focused | null {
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
        control: focused,
        span: focused.getBoundingClientRect(),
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
