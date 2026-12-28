import { act, renderHook } from '@testing-library/react-native';
import {
    Platform,
    type LayoutChangeEvent,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ViewInstance,
} from 'react-native';

import { setWindow } from '@/test-utils/window';

import { usePhonePlate } from './phone-plate';

describe('usePhonePlate', () => {
    /** The plate on screen, which only the web can measure. */
    const plate = { height: 0, getBoundingClientRect: () => ({ height: plate.height }) };

    beforeEach(() => setWindow({ width: 412 }));

    afterEach(() => jest.restoreAllMocks());

    async function renderPlate() {
        const plateRef = { current: plate as unknown as ViewInstance };
        return renderHook(({ wide }: { wide: boolean }) => usePhonePlate({ wide, plateRef }), {
            initialProps: { wide: false },
        });
    }

    type Hook = Awaited<ReturnType<typeof renderPlate>>['result'];

    /** Reports a plate's height, as a layout event does. */
    function reportPlate(hook: Hook, height: number) {
        hook.current.onPlateLayout({ nativeEvent: { layout: { height } } } as LayoutChangeEvent);
    }

    /** Scrolls a page with plenty of room to `y`. */
    async function scrollTo(hook: Hook, y: number) {
        await act(async () =>
            hook.current.onScroll({
                nativeEvent: {
                    contentOffset: { x: 0, y },
                    contentSize: { width: 412, height: 2000 },
                    layoutMeasurement: { width: 412, height: 800 },
                },
            } as NativeSyntheticEvent<NativeScrollEvent>),
        );
    }

    it('uses the height of a tall plate at this width again, even while the plate is compact', async () => {
        const { result: hook } = await renderPlate();
        reportPlate(hook, 250);
        await setWindow({ width: 360 });
        reportPlate(hook, 300);
        await scrollTo(hook, 100);

        await setWindow({ width: 412 });
        reportPlate(hook, 54);

        expect(hook.current.compact).toBe(true);

        expect(hook.current.plateHeights.current).toEqual({ tall: 250, compact: 54 });
    });

    it('measures the plate it draws on the web, and not one that a late event is about', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        plate.height = 250;
        const { result: hook } = await renderPlate();

        expect(hook.current.plateHeights.current.tall).toBe(250);

        plate.height = 60;
        await scrollTo(hook, 100);
        reportPlate(hook, 250);

        expect(hook.current.plateHeights.current).toEqual({ tall: 250, compact: 60 });
    });

    it('comes back tall from a wide window until something scrolls', async () => {
        const { result: hook, rerender } = await renderPlate();
        await scrollTo(hook, 100);

        expect(hook.current.compact).toBe(true);

        await rerender({ wide: true });

        expect(hook.current.compact).toBe(false);

        await rerender({ wide: false });

        expect(hook.current.compact).toBe(false);

        await scrollTo(hook, 100);

        expect(hook.current.compact).toBe(true);
    });
});
