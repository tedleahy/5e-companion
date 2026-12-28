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

import { lookAtScroller, scrollForResize } from './web-scroll';

/** How far down each section was when it was last on screen, in points. Unset means at the top. */
export type ScrollPositions = RefObject<Partial<Record<SheetTab, number>>>;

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
    // The rest is only for the web. `playerMoves` in the scroller's record when last read.
    const seenMoves = useRef(0);
    // Whether the player has done something since the last resize that can change how long the section
    // is, such as a search.
    const hasPlayerChanged = useRef(false);

    const recordBeforeResize = useEffectEvent(() => {
        hasPlayerChanged.current = false;
        const scroller = scrollRef.current as unknown as Element | null;
        if (!active || !scroller) return;

        const record = lookAtScroller(scroller);
        if (record.playerMoves !== seenMoves.current) {
            seenMoves.current = record.playerMoves;
            positionsRef.current[section] = record.at;
        }
        // Another size can come before React renders this one.
        record.heldFor = 'place';
    });
    const noteAction = useEffectEvent((event: Event) => {
        const scroller = scrollRef.current as unknown as Element | null;
        if (scroller?.contains(event.target as Node) && canChangeContent(event)) {
            hasPlayerChanged.current = true;
        }
    });
    useEffect(() => {
        if (Platform.OS !== 'web') return;
        const subscription = Dimensions.addEventListener('change', () => recordBeforeResize());
        const page = globalThis.document;
        const handleAction = (event: Event) => noteAction(event);
        for (const type of ACTIONS) page?.addEventListener(type, handleAction, true);
        return () => {
            subscription.remove();
            for (const type of ACTIONS) page?.removeEventListener(type, handleAction, true);
        };
    }, []);

    // A browser lays the page out when asked to scroll it, so the new size's layout is ready here.
    const restoreOnWeb = useEffectEvent(() => {
        const scroller = scrollRef.current as unknown as Element | null;
        if (Platform.OS !== 'web' || !active || !scroller) return;
        scrollForResize(scroller, positionsRef.current[section] ?? 0, 'place');
        seenMoves.current = lookAtScroller(scroller).playerMoves;
    });
    useLayoutEffect(() => restoreOnWeb(), [active, windowSize]);

    /**
     * Makes where the scroller is now the section's place, unless a resize put it there.
     *
     * @returns Whether it did.
     */
    const recordOnWeb = (scroller: Element) => {
        const { at, heldFor, playerMoves } = lookAtScroller(scroller);
        const isPlace = !heldFor || hasPlayerChanged.current || playerMoves !== seenMoves.current;
        if (isPlace) {
            seenMoves.current = playerMoves;
            positionsRef.current[section] = at;
        }
        return isPlace;
    };

    const handleContentSizeChange = () => {
        if (Platform.OS !== 'web') return keepRestoring();

        const scroller = scrollRef.current as unknown as Element | null;
        if (!isActive.current || !scroller) return;
        // A search that leaves nothing to scroll sends no scroll event, so this may be the only sign.
        if (recordOnWeb(scroller)) return;

        // Some text only finds out how it wraps after a resize, and can make room for the place then.
        const y = positionsRef.current[section] ?? 0;
        const { at, heldFor } = lookAtScroller(scroller);
        if (heldFor === 'place' && at < y) scrollForResize(scroller, y, 'place');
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

            if (Platform.OS === 'web') {
                recordOnWeb(scrollRef.current as unknown as Element);
                return;
            }

            const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
            const { y } = contentOffset;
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

/** What a browser sends when the player does something that can change how long a section is. */
const ACTIONS = ['input', 'click'];

/** Whether one of `ACTIONS` types something or presses a button, including with the keyboard. */
function canChangeContent({ type, target }: Event) {
    return type === 'input' || (target as Element).closest('button') !== null;
}
