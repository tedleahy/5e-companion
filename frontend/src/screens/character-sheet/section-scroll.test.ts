import { act, renderHook } from '@testing-library/react-native';
import {
    Dimensions,
    Platform,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewInstance,
} from 'react-native';

import { setWindow } from '@/test-utils/window';

import { useSectionScroll, type ScrollPositions } from './section-scroll';

describe('useSectionScroll on the web', () => {
    /** A column that can't scroll past its end, as in a browser. */
    const scroller = {
        clientHeight: 400,
        scrollHeight: 1200,
        offset: 0,
        get scrollTop() {
            return Math.min(this.offset, this.scrollHeight - this.clientHeight);
        },
        set scrollTop(y: number) {
            this.offset = Math.min(y, this.scrollHeight - this.clientHeight);
        },
        contains: () => true,
    };
    let page: EventTarget;
    let positionsRef: ScrollPositions;
    let hook: { current: ReturnType<typeof useSectionScroll> };

    beforeEach(async () => {
        await setWindow({ height: 400 });
        jest.replaceProperty(Platform, 'OS', 'web');
        Object.assign(scroller, { clientHeight: 400, scrollHeight: 1200, offset: 0 });
        page = new EventTarget();
        Object.assign(globalThis, { document: page });
        positionsRef = { current: {} };
        const { result } = await renderHook(() =>
            useSectionScroll({
                scrollRef: { current: scroller as unknown as ScrollViewInstance },
                positionsRef,
                section: 'gear',
                active: true,
            }),
        );
        hook = result;
        scroller.scrollTop = 60;
        reportScroll();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete (globalThis as { visualViewport?: unknown }).visualViewport;
        delete (globalThis as { document?: unknown }).document;
    });

    /** Tells the hook where the column is, as React Native Web does after any scroll. */
    function reportScroll() {
        hook.current.onScroll({
            nativeEvent: { contentOffset: { x: 0, y: scroller.scrollTop } },
        } as NativeSyntheticEvent<NativeScrollEvent>);
    }

    /** Does something in the column, on a button or on nothing in particular. */
    function playerDoes(type: string, { isButton = false } = {}) {
        const target = { closest: () => (isButton ? {} : null) };
        page.dispatchEvent(Object.defineProperty(new Event(type), 'target', { value: target }));
    }

    /** Resizes the window, and the column with it. */
    async function resize(height: number) {
        scroller.clientHeight = height;
        await setWindow({ height });
    }

    it('goes back to its place once there is room again', async () => {
        await resize(1180);
        reportScroll();

        expect(scroller.scrollTop).toBe(20);

        await resize(400);

        expect(scroller.scrollTop).toBe(60);
    });

    it('goes back after two sizes that React renders together', async () => {
        await act(async () => {
            for (const height of [1180, 1100]) {
                scroller.clientHeight = height;
                Dimensions.set({ window: { ...Dimensions.get('window'), height } });
            }
        });
        await resize(400);

        expect(scroller.scrollTop).toBe(60);
    });

    it.each([
        ['down', 210],
        ['up', 30],
    ])('keeps a scroll %s that a resize is reported before', async (_way, y) => {
        scroller.scrollTop = y;
        await resize(401);
        reportScroll();

        expect(scroller.scrollTop).toBe(y);

        expect(positionsRef.current.gear).toBe(y);
    });

    describe('when the scroller gets shorter still after a resize', () => {
        /** Leaves this much to scroll, with the content where the browser then puts it. */
        function shortenTo(room: number) {
            scroller.scrollHeight = scroller.clientHeight + room;
            scroller.scrollTop = Math.min(scroller.offset, room);
        }

        beforeEach(async () => {
            await resize(1160);

            expect(scroller.scrollTop).toBe(40);
        });

        it('goes back to its place if that was the plate shrinking', async () => {
            shortenTo(20);
            reportScroll();
            scroller.scrollHeight = 1200;
            await resize(400);

            expect(scroller.scrollTop).toBe(60);
        });

        it('stays with a scroll made after the plate shrank', async () => {
            shortenTo(20);
            reportScroll();
            scroller.scrollTop = 5;
            reportScroll();
            scroller.scrollHeight = 1200;
            await resize(400);

            expect(scroller.scrollTop).toBe(5);
        });

        it.each([
            ['typing', 'input', {}],
            ['clicking a button', 'click', { isButton: true }],
        ])('stays where it is if that was the player %s', async (_action, type, options) => {
            playerDoes(type, options);
            shortenTo(0);
            hook.current.onContentSizeChange();
            scroller.scrollHeight = 1200;
            await resize(400);

            expect(scroller.scrollTop).toBe(0);
        });

        it('goes back to its place after a click on nothing', async () => {
            playerDoes('click');
            shortenTo(20);
            reportScroll();
            scroller.scrollHeight = 1200;
            await resize(400);

            expect(scroller.scrollTop).toBe(60);
        });
    });

    it('goes back to its place if text makes room for it after a resize', async () => {
        await resize(1180);

        expect(scroller.scrollTop).toBe(20);

        scroller.scrollHeight = 1300;
        hook.current.onContentSizeChange();

        expect(scroller.scrollTop).toBe(60);
    });

    it('stays put when there is more room after the player has scrolled', async () => {
        await resize(1180);
        scroller.scrollTop = 10;
        scroller.scrollHeight = 1300;
        hook.current.onContentSizeChange();

        expect(scroller.scrollTop).toBe(10);
    });

    it.each([1, 0.25])('adds up scrolls of only %d points', async (step) => {
        await resize(1180);
        for (let moved = 0; moved < 16; moved += step) {
            scroller.scrollTop -= step;
            reportScroll();
        }
        await resize(400);

        expect(scroller.scrollTop).toBe(4);
    });

    it('keeps a scroll made after a resize that cut it short', async () => {
        await resize(1180);
        scroller.scrollTop = 10;
        reportScroll();

        await resize(400);

        expect(scroller.scrollTop).toBe(10);
    });

    it('ignores a scroller cut short by a size that no event has told of yet', async () => {
        const { width } = Dimensions.get('window');
        Object.assign(globalThis, { visualViewport: { width, height: 1180, scale: 1 } });
        scroller.clientHeight = 1180;
        reportScroll();

        expect(positionsRef.current.gear).toBe(60);
    });
});
