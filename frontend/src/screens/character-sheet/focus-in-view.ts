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

/** The heights of a phone's plate, in points, as last measured. */
export type PlateHeights = RefObject<{ tall: number; compact: number }>;

type FocusInViewOptions = {
    bodyRef: RefObject<ViewInstance | null>;
    headerRef: RefObject<ViewInstance | null>;
    plateHeights: PlateHeights;
    minCompactScroll: number | null;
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
 * @param options.plateHeights - How tall a phone's plate is, tall and compact.
 * @param options.minCompactScroll - The least a phone's page can scroll without its compact plate
 *   growing back, in points. Null when the plate isn't compact.
 */
export function useFocusInView({
    bodyRef,
    headerRef,
    plateHeights,
    minCompactScroll,
}: FocusInViewOptions) {
    const lastSeen = useRef<LastSeen | null>(null);
    // `resized` is from the browser telling of a new size until React has rendered it, and `settling`
    // is for a while after that.
    const phase = useRef<'steady' | 'resized' | 'settling'>('steady');
    // Where the control's scroller was before any correction for this size, in points. Corrections are
    // measured from here, so that one made under a tall plate shrinks when the plate does.
    const start = useRef<{ scroller: Element; scrollTop: number } | null>(null);
    const settleFrame = useRef(0);

    const look = useEffectEvent(() => {
        const focused = findFocused(bodyRef.current, headerRef.current);
        lastSeen.current = focused && {
            control: focused.control,
            scroller: focused.scroller,
            scrollTop: focused.scroller.scrollTop,
            inView: distanceToShow(focused.span, focused.view) === 0,
        };
    });

    /**
     * Scrolls to the control if it was in view before the resize.
     *
     * @param isNewSize - Whether this is the first time at this size, when `useSectionScroll` has just
     *   moved the scroller. After that, anything else that moves it is the player.
     */
    const keepShowing = useEffectEvent((isNewSize: boolean) => {
        const seen = lastSeen.current;
        if (!isNewSize && seen && hasScrolledSince(seen)) {
            phase.current = 'steady';
            look();
            return;
        }

        const inView = seen?.inView ?? false;
        const focused = findFocused(bodyRef.current, headerRef.current);
        if (focused && inView) {
            if (start.current?.scroller !== focused.scroller) {
                start.current = {
                    scroller: focused.scroller,
                    scrollTop: focused.scroller.scrollTop,
                };
            }
            const { tall, compact } = plateHeights.current;
            const target = scrollToShow(start.current.scrollTop, focused, {
                minScroll: minCompactScroll ?? 0,
                growth: minCompactScroll === null ? 0 : tall - compact,
            });
            if (target !== focused.scroller.scrollTop) scrollForResize(focused.scroller, target);
        }
        lastSeen.current = focused && {
            control: focused.control,
            scroller: focused.scroller,
            scrollTop: focused.scroller.scrollTop,
            // Even if there wasn't enough room to show it, so that a later size with room does.
            inView,
        };
    });

    // Focus or scrolling that React Native Web hasn't had time to report before a new size.
    const lookBeforeResize = useEffectEvent(() => {
        const seen = lastSeen.current;
        const focused = findFocused(bodyRef.current, headerRef.current);
        const isStale =
            focused?.control !== seen?.control || (seen !== null && hasScrolledSince(seen));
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
                if (target !== seen?.scroller || !hasScrolledSince(seen)) return;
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
            cancelAnimationFrame(settleFrame.current);
            lookBeforeResize();
        });

        return () => {
            page.removeEventListener('focusin', handleFocus);
            page.removeEventListener('scroll', handleScroll, true);
            subscription.remove();
            cancelAnimationFrame(settleFrame.current);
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
        const isNewSize = phase.current === 'resized';
        phase.current = 'settling';
        keepShowing(isNewSize);

        // Text can report its new height after this, and move the control without the sheet rendering
        // again. So look at every frame until things have had time to settle.
        const settlesAt = performance.now() + SETTLE_TIME;
        const settle = () => {
            if (phase.current !== 'settling') return;
            if (!hasUnreportedSize()) {
                keepShowing(false);
                if (performance.now() >= settlesAt) {
                    phase.current = 'steady';
                    // The new size can also have brought it into view.
                    if (!lastSeen.current?.inView) look();
                    return;
                }
            }
            settleFrame.current = requestAnimationFrame(settle);
        };
        cancelAnimationFrame(settleFrame.current);
        settleFrame.current = requestAnimationFrame(settle);
    });
}

/** Whether the player has scrolled away from where a control was last seen. */
function hasScrolledSince({ scroller, scrollTop }: LastSeen) {
    return hasPlayerScrolled(scroller, scrollTop);
}

/**
 * Where to scroll to show a control, moving as little as possible from a starting point, in points.
 *
 * @param startsAt - The starting point. The scroller may be somewhere else by now.
 * @param focused - The control and its scroller, as they are now.
 * @param plate - A compact plate's effect. Above `minScroll` it grows by `growth`, which pushes the
 *   control down. If that would hide the control, the page stays at `minScroll` or below it.
 */
function scrollToShow(
    startsAt: number,
    { scroller, span, view }: Focused,
    plate: { minScroll: number; growth: number },
) {
    const moved = scroller.scrollTop - startsAt;
    const atStart = { top: span.top + moved, bottom: span.bottom + moved };
    const target = startsAt + distanceToShow(atStart, view);
    if (target >= plate.minScroll) return target;

    const grown = {
        control: { top: atStart.top + plate.growth, bottom: atStart.bottom + plate.growth },
        view: { top: view.top + plate.growth, bottom: view.bottom },
    };
    const showsWhenGrown = distanceToShow(grown.control, grown.view) === 0;
    return showsWhenGrown ? target : plate.minScroll;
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
 * it is showing. It leaves the same space beside the control as a browser does, or less in a view
 * without room for that.
 *
 * @param control - The control's top and bottom edges.
 * @param view - The edges of the part of the scroller that shows, on the same scale.
 */
export function distanceToShow(control: Span, view: Span): number {
    // Edges can fall between pixels.
    const isShowing = control.top >= view.top - 1 && control.bottom <= view.bottom + 1;
    if (isShowing) return 0;

    const spare = view.bottom - view.top - (control.bottom - control.top);
    const clearance = Math.min(FOCUS_CLEARANCE, Math.max(0, spare / 2));
    const toTop = control.top - clearance - view.top;
    if (control.top < view.top) return toTop;

    // One too tall for the view shows its top.
    return Math.min(toTop, control.bottom + clearance - view.bottom);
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
