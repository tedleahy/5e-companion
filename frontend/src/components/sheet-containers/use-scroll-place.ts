import { createContext, use, useRef, type RefObject } from 'react';
import type {
    LayoutChangeEvent,
    NativeScrollEvent,
    NativeSyntheticEvent,
    ScrollViewInstance,
} from 'react-native';

/**
 * How far down a pad is scrolled, from 0 at the top to 1 at the end. It's a share because text wraps
 * differently in each container. `SheetSurface` keeps it while crossing 720 points swaps the scroller.
 * Null for a container on its own, which always starts at the top.
 */
export const ScrollPlaceContext = createContext<RefObject<number> | null>(null);

/** Props for a container's `ScrollView`, which start it where the last one was and remember its place. */
export function useScrollPlace() {
    const ownPlaceRef = useRef(0);
    const placeRef = use(ScrollPlaceContext) ?? ownPlaceRef;
    const ref = useRef<ScrollViewInstance>(null);
    const size = useRef({ width: 0, height: 0, content: 0 });
    const startY = useRef(0);
    const hasMoved = useRef(false);

    const goToStart = () => {
        const { height, content } = size.current;
        if (hasMoved.current || placeRef.current === 0 || !height || !content) return;
        startY.current = placeRef.current * Math.max(0, content - height);
        ref.current?.scrollTo({ y: startY.current, animated: false });
    };

    return {
        ref,
        scrollEventThrottle: 16,
        // A panel's height can take two goes, while the plate above it is measured.
        onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
            size.current.width = layout.width;
            size.current.height = layout.height;
            goToStart();
        },
        onContentSizeChange: (_width: number, content: number) => {
            const isFirst = size.current.content === 0;
            size.current.content = content;
            if (isFirst) goToStart();
        },
        onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
            const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
            const range = contentSize.height - layoutMeasurement.height;
            // A new window size can cut this scroller short just before the other container replaces it.
            const isResized =
                Math.abs(layoutMeasurement.width - size.current.width) >= 1 ||
                Math.abs(layoutMeasurement.height - size.current.height) >= 1;
            // With only a few pixels to scroll, working the place out from where it starts would round it.
            const isAtStart = Math.abs(contentOffset.y - startY.current) < 1;
            if (range <= 0 || isResized || (isAtStart && !hasMoved.current)) return;
            hasMoved.current = true;
            placeRef.current = contentOffset.y / range;
        },
    };
}
