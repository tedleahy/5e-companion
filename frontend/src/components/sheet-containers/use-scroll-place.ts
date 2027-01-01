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
 */
export const ScrollPlaceContext = createContext<RefObject<number>>({ current: 0 });

/** Props for a container's `ScrollView`, which start it where the last one was and remember its place. */
export function useScrollPlace() {
    const placeRef = use(ScrollPlaceContext);
    const ref = useRef<ScrollViewInstance>(null);
    const size = useRef({ width: 0, height: 0, content: 0 });
    const isRestored = useRef(false);

    const restore = () => {
        const { height, content } = size.current;
        // Which of the two comes first depends on the platform.
        if (isRestored.current || !height || !content) return;
        isRestored.current = true;
        if (placeRef.current > 0) {
            ref.current?.scrollTo({ y: placeRef.current * (content - height), animated: false });
        }
    };

    return {
        ref,
        scrollEventThrottle: 16,
        onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
            size.current.width = layout.width;
            size.current.height = layout.height;
            restore();
        },
        onContentSizeChange: (_width: number, content: number) => {
            size.current.content = content;
            restore();
        },
        onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
            const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
            const range = contentSize.height - layoutMeasurement.height;
            // A new window size can cut this scroller short just before the other container replaces it.
            const isResized = Math.abs(layoutMeasurement.width - size.current.width) >= 1;
            if (range > 0 && !isResized) placeRef.current = contentOffset.y / range;
        },
    };
}
