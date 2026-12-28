import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react';
import {
    Dimensions,
    Platform,
    useWindowDimensions,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewInstance,
} from 'react-native';

import type { SheetTab } from '@/components/sheet-tabs';

/** How far down each section was when it was last on screen, in points. Unset means at the top. */
export type ScrollPositions = RefObject<Partial<Record<SheetTab, number>>>;

/** What a browser sends when the player does something that can change how long a section is. */
const ACTIONS = ['click', 'input', 'keydown'];

/** Where each scroller was left by the last resize. Unset once the player has moved it. */
const resizedTo = new WeakMap<Element, number>();

/**
 * Scrolls after a resize, on the web, without that counting as the section's place. It stays wherever
 * the player last scrolled to.
 *
 * @param scroller - The element that scrolls.
 * @param y - Where to, in points.
 */
export function scrollForResize(scroller: Element, y: number) {
    // Even going nowhere would stop a scroll that's still gliding.
    if (scroller.scrollTop !== y) scroller.scrollTop = y;
    // Read back, because there may be less room than that.
    resizedTo.set(scroller, scroller.scrollTop);
}

/**
 * Whether the player has scrolled since a scroller was last seen, on the web. A new size can cut a
 * scroller short, which leaves it at its end. That doesn't count.
 *
 * @param scroller - The element that scrolls.
 * @param lastSeenAt - Where it was then, in points.
 */
export function hasPlayerScrolled(scroller: Element, lastSeenAt: number): boolean {
    const end = scroller.scrollHeight - scroller.clientHeight;
    // A browser rounds the heights, but not where it's scrolled to.
    return Math.abs(scroller.scrollTop - Math.min(lastSeenAt, end)) > 1;
}

/**
 * Whether the page already has a new size that no event has told of yet, on the web. That happens
 * while the window is dragged, and can cut a scroller short.
 */
export function hasUnreportedSize(): boolean {
    const viewport = globalThis.visualViewport;
    if (!viewport) return false;

    // React Native Web works out the size it last heard of this way.
    const { width, height } = Dimensions.get('window');
    return (
        width !== Math.round(viewport.width * viewport.scale) ||
        height !== Math.round(viewport.height * viewport.scale)
    );
}

type SectionScrollOptions = {
    scrollRef: RefObject<ScrollViewInstance | null>;
    positionsRef: ScrollPositions;
    section: SheetTab;
    active: boolean;
};

/**
 * Keeps a section's place as the window is resized, when the scroller it's in can change: a phone
 * scrolls the whole sheet, and wider windows scroll each column. Call it for each scroller that can
 * show the section, and give the scroller the handlers it returns.
 *
 * A new size can leave too little room to get to the section's place. The scroller then goes as far as
 * it can, and back to the place at the next size with room, unless the player has scrolled since.
 *
 * @param options.scrollRef - The scroller.
 * @param options.positionsRef - Every section's place, shared by everything that scrolls in one sheet.
 * @param options.section - The section inside this scroller.
 * @param options.active - Whether this is the scroller that moves the section in this layout. When it
 *   becomes that, it goes to the section's place.
 */
export function useSectionScroll({
    scrollRef,
    positionsRef,
    section,
    active,
}: SectionScrollOptions) {
    const isActive = useRef(false);
    // Whether it's still on its way to the section's place.
    const isRestoring = useRef(false);
    // This scroller's width when it last recorded a place. Null until it does so in this layout. Only
    // for Android and iOS.
    const recordedWidth = useRef<number | null>(null);
    const windowSize = useWindowDimensions();
    // Whether the window has a new size that React hasn't rendered yet. Only for the web.
    const isResizing = useRef(false);
    // Whether the player has typed or pressed anything in the scroller since the last resize. Only
    // for the web.
    const hasPlayerActed = useRef(false);

    // A browser tells of a new size before any scrolling just ahead of it, so look for that here.
    const recordBeforeResize = useEffectEvent(() => {
        isResizing.current = true;
        hasPlayerActed.current = false;
        const scroller = scrollRef.current as unknown as Element | null;
        if (!active || !scroller) return;

        const lastSeenAt = resizedTo.get(scroller) ?? positionsRef.current[section] ?? 0;
        if (hasPlayerScrolled(scroller, lastSeenAt)) {
            positionsRef.current[section] = scroller.scrollTop;
        }
        // For the next size, which can come before React renders this one.
        resizedTo.set(scroller, scroller.scrollTop);
    });
    const noteAction = useEffectEvent((target: Node) => {
        const scroller = scrollRef.current as unknown as Element | null;
        if (scroller?.contains(target)) hasPlayerActed.current = true;
    });
    useEffect(() => {
        if (Platform.OS !== 'web') return;
        const subscription = Dimensions.addEventListener('change', () => recordBeforeResize());
        const page = globalThis.document;
        const handleAction = ({ target }: Event) => noteAction(target as Node);
        for (const type of ACTIONS) page?.addEventListener(type, handleAction, true);
        return () => {
            subscription.remove();
            for (const type of ACTIONS) page?.removeEventListener(type, handleAction, true);
        };
    }, []);

    // A browser lays the page out when asked to scroll it, so the new size's layout is ready here.
    const restoreOnWeb = useEffectEvent(() => {
        isResizing.current = false;
        const scroller = scrollRef.current as unknown as Element | null;
        if (Platform.OS !== 'web' || !active || !scroller) return;
        scrollForResize(scroller, positionsRef.current[section] ?? 0);
    });
    useLayoutEffect(() => restoreOnWeb(), [active, windowSize]);

    const handleContentSizeChange = () => {
        if (Platform.OS !== 'web') return keepRestoring();

        // The player made the section longer or shorter, such as with a search. If that leaves nothing
        // to scroll there's no scroll event, so note the place here.
        const scroller = scrollRef.current as unknown as Element | null;
        if (!isActive.current || !hasPlayerActed.current || !scroller) return;
        resizedTo.delete(scroller);
        positionsRef.current[section] = scroller.scrollTop;
    };

    const keepRestoring = () => {
        const y = positionsRef.current[section];
        if (isRestoring.current && y) scrollRef.current?.scrollTo({ y, animated: false });
    };

    useLayoutEffect(() => {
        if (!active) return;
        isActive.current = true;
        recordedWidth.current = null;
        // Android and iOS lay out later, and can take a few layouts to have room: the header's new
        // height and the navigation bar's come late.
        if (Platform.OS !== 'web') isRestoring.current = true;
        return () => {
            isActive.current = false;
            isRestoring.current = false;
        };
    }, [active]);

    return {
        onLayout: keepRestoring,
        onContentSizeChange: handleContentSizeChange,
        // From here on, more room is the player's doing, such as with a note's Show all.
        onTouchStart: () => {
            isRestoring.current = false;
        },
        onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
            // React Native Web reports the end of a scroll 100 ms late, which can be after another
            // scroller has taken over and this one is back at the top.
            if (!isActive.current) return;

            const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
            const { y } = contentOffset;
            if (Platform.OS === 'web') {
                // A browser fits the old layout to the new window first, which can cut the scroller
                // short. Then it reports where `scrollForResize` put it, and a phone's plate that
                // shrinks in reply can cut it short again. None of that is the player's doing.
                if (isResizing.current || hasUnreportedSize()) return;
                const scroller = scrollRef.current as unknown as Element;
                const lastSeenAt = resizedTo.get(scroller);
                const isPlayer =
                    lastSeenAt === undefined ||
                    hasPlayerActed.current ||
                    hasPlayerScrolled(scroller, lastSeenAt);
                if (!isPlayer) {
                    resizedTo.set(scroller, y);
                    return;
                }
                resizedTo.delete(scroller);
                positionsRef.current[section] = y;
                return;
            }

            // Moving up from anywhere leaves the end behind, so this is a scroller cut short by a new
            // size. Android does it to the old layout as the window changes, before React can. At the
            // same width it's the content that got shorter, such as in a search, and the place moved.
            const cutShort =
                layoutMeasurement.width !== recordedWidth.current &&
                y < (positionsRef.current[section] ?? 0) &&
                y >= Math.floor(contentSize.height - layoutMeasurement.height);
            if (cutShort) return;

            positionsRef.current[section] = y;
            recordedWidth.current = layoutMeasurement.width;
            isRestoring.current = false;
        },
    };
}
