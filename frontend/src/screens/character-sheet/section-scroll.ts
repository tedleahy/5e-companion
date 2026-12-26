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
 * @param options.positionsRef - Every section's place, shared by all the scrollers of one sheet.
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
    const waitsForLayout = useRef(false);

    const restore = () => {
        const y = positionsRef.current[section];
        if (y) scrollRef.current?.scrollTo({ y, animated: false });
    };
    const start = useEffectEvent(() => {
        // A browser lays the page out when asked to scroll it. Android and iOS do it later, and
        // can't scroll past the end of the old layout until then.
        if (Platform.OS === 'web') restore();
        else waitsForLayout.current = true;
    });

    useLayoutEffect(() => {
        if (!active) return;
        isActive.current = true;
        start();
        return () => {
            isActive.current = false;
            waitsForLayout.current = false;
        };
    }, [active]);

    return {
        onLayout: () => {
            if (!waitsForLayout.current) return;
            waitsForLayout.current = false;
            restore();
        },
        onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
            // React Native Web reports the end of a scroll 100 ms late, which can be after another
            // scroller has taken over and this one is back at the top.
            if (isActive.current) positionsRef.current[section] = nativeEvent.contentOffset.y;
        },
    };
}
