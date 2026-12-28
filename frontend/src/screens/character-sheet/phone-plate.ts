import { useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
    Dimensions,
    Platform,
    type LayoutChangeEvent,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ViewInstance,
} from 'react-native';

import type { PlateHeights } from './focus-in-view';

/** Scroll offset in points where the tall header snaps to the compact header. */
const COLLAPSE_SCROLL_Y = 56;

/** Scroll offset in points at or below which the compact header expands back to tall. */
const EXPAND_SCROLL_Y = 16;

/** Fallback tall plate height in points before layout measures the rendered plate. */
const DEFAULT_TALL_PLATE_HEIGHT = 246;

/** Fallback compact plate height in points before layout measures the rendered plate. */
const DEFAULT_COMPACT_PLATE_HEIGHT = 54;

type PhonePlateOptions = {
    wide: boolean;
    plateRef: RefObject<ViewInstance | null>;
};

/**
 * Decides when a phone's plate shrinks as the page scrolls, and when it grows back. Give the plate's
 * slot and the page's scroller the handlers it returns.
 *
 * Call it before `useFocusInView`, which needs the new plate's height as soon as it's drawn.
 *
 * @param options.wide - Whether the window is too wide for a phone's plate. Those plates never shrink.
 * @param options.plateRef - What holds the plate, and is the same height.
 */
export function usePhonePlate({ wide, plateRef }: PhonePlateOptions) {
    const [compact, setCompact] = useState(false);
    const plateHeights: PlateHeights = useRef({
        tall: DEFAULT_TALL_PLATE_HEIGHT,
        compact: DEFAULT_COMPACT_PLATE_HEIGHT,
    });
    // The tall plate's height at each window width it has been drawn at, since its text wraps.
    const tallHeights = useRef(new Map<number, number>());
    const scrollMetrics = useRef({ layoutHeight: 0, contentHeight: 0 });

    // If the window narrows again, going back to the section's place shrinks it as any scroll does.
    if (wide && compact) setCompact(false);

    /**
     * Keeps the height of the plate on screen, tall or compact.
     *
     * @param reported - A height that a layout event gave, in points. The web measures it again, because
     *   React Native Web sends the event a moment late, when another plate can have taken over.
     */
    const recordPlateHeight = (reported: number) => {
        const plate = plateRef.current as unknown as Element | null;
        const height =
            (Platform.OS === 'web' && plate?.getBoundingClientRect?.().height) || reported;
        const { width } = Dimensions.get('window');
        if (height > 0 && !compact) tallHeights.current.set(width, height);
        if (height > 0) plateHeights.current[compact ? 'compact' : 'tall'] = height;
        plateHeights.current.tall = tallHeights.current.get(width) ?? plateHeights.current.tall;
    };
    // `useFocusInView` needs the height before that event comes.
    const recordNewPlate = useEffectEvent(() => recordPlateHeight(0));
    useLayoutEffect(() => {
        if (Platform.OS === 'web') recordNewPlate();
    });

    // After a snap or resize, use the actual space left to scroll. The measured plate
    // height can differ from the estimate used before the first collapse.
    const checkCompactLayout = () => {
        const { contentHeight, layoutHeight } = scrollMetrics.current;
        if (
            compact &&
            contentHeight > 0 &&
            layoutHeight > 0 &&
            contentHeight - layoutHeight <= EXPAND_SCROLL_Y
        ) {
            setCompact(false);
        }
    };

    return {
        compact,
        plateHeights,
        /** The least the page can scroll without the compact plate growing back. Null when it's tall. */
        minCompactScroll: compact ? EXPAND_SCROLL_Y + 1 : null,
        /** Goes back to the tall plate, for a page that is about to go to its top. */
        expand: () => setCompact(false),
        onPlateLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
            recordPlateHeight(layout.height),
        onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
            const next = nextCompactState({
                compact,
                scrollY: nativeEvent.contentOffset.y,
                contentHeight:
                    nativeEvent.contentSize?.height ?? scrollMetrics.current.contentHeight,
                layoutHeight:
                    nativeEvent.layoutMeasurement?.height ?? scrollMetrics.current.layoutHeight,
                tallHeight: plateHeights.current.tall,
                compactHeight: plateHeights.current.compact,
            });
            if (next !== compact) setCompact(next);
        },
        onScrollLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
            scrollMetrics.current.layoutHeight = layout.height;
            checkCompactLayout();
        },
        onContentSizeChange: (height: number) => {
            scrollMetrics.current.contentHeight = height;
            checkCompactLayout();
        },
    };
}

type CompactStateInput = {
    compact: boolean;
    scrollY: number;
    contentHeight: number;
    layoutHeight: number;
    tallHeight: number;
    compactHeight: number;
};

/**
 * Decides whether the header should be compact for a scroll position. Skips collapsing when
 * shrinking the header would let the whole body fit on screen and clamp scroll back to the top.
 */
function nextCompactState({
    compact,
    scrollY,
    contentHeight,
    layoutHeight,
    tallHeight,
    compactHeight,
}: CompactStateInput): boolean {
    if (compact) return scrollY > EXPAND_SCROLL_Y;
    if (scrollY < COLLAPSE_SCROLL_Y) return false;

    if (contentHeight > 0 && layoutHeight > 0) {
        const headerShrink = Math.max(0, tallHeight - compactHeight);
        const maxScrollWhenCompact = contentHeight - headerShrink - layoutHeight;
        if (maxScrollWhenCompact <= EXPAND_SCROLL_Y) return false;
    }

    return true;
}
