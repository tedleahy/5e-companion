import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react';
import {
    Platform,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewInstance,
} from 'react-native';

import type { SheetTab } from '@/components/sheet-tabs';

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
    // This scroller's width when it last recorded a place. Null until it does so in this layout.
    const recordedWidth = useRef<number | null>(null);

    const restore = () => {
        const y = positionsRef.current[section];
        if (y) scrollRef.current?.scrollTo({ y, animated: false });
    };
    const start = useEffectEvent(() => {
        // A browser lays the page out when asked to scroll it. Android and iOS do it later, and can
        // take a few layouts to have room: the header's new height and the navigation bar's come late.
        if (Platform.OS === 'web') restore();
        else isRestoring.current = true;
    });

    const keepRestoring = () => {
        if (isRestoring.current) restore();
    };

    useLayoutEffect(() => {
        if (!active) return;
        isActive.current = true;
        recordedWidth.current = null;
        start();
        return () => {
            isActive.current = false;
            isRestoring.current = false;
        };
    }, [active]);

    return {
        onLayout: keepRestoring,
        onContentSizeChange: keepRestoring,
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
