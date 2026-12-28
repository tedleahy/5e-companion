import { act, renderHook } from '@testing-library/react-native';
import { Dimensions, Platform, useWindowDimensions, type ViewInstance } from 'react-native';

import { setWindow } from '@/test-utils/window';

import { distanceToShow, useFocusInView } from './focus-in-view';

describe('distanceToShow', () => {
    const view = { top: 100, bottom: 400 };

    it.each([
        ['in the middle', 200, 244, 0],
        ['right at the top', 100, 144, 0],
        ['right at the bottom', 356, 400, 0],
        ['under the header', 60, 104, -52],
        ['partly past the end', 380, 424, 36],
        ['far past the end', 500, 544, 156],
        ['too tall, past the end', 300, 700, 200],
        ['too tall, from above', 50, 450, -50],
    ])('shows a control %s', (_place, top, bottom, expected) => {
        expect(distanceToShow({ top, bottom }, view)).toBe(expected);
    });

    it.each([
        ['centers a control that has little space beside it', 352, 36],
        ['shows the top of a control that has too little', 380, 10],
    ])('%s', (_what, viewTop, expected) => {
        expect(distanceToShow({ top: 390, bottom: 434 }, { top: viewTop, bottom: 400 })).toBe(
            expected,
        );
    });
});

describe('useFocusInView', () => {
    /** Where the page draws things, in points. */
    let layout: { headerBottom: number; windowHeight: number; buttonTop: number };
    /** Whether the browser shows a focus ring, which it doesn't after a click. */
    let showsRing: boolean;
    let page: EventTarget & { activeElement: unknown };

    const header = {
        getBoundingClientRect: () => ({ top: 0, bottom: layout.headerBottom }),
    };
    const scroller = {
        overflowY: 'auto',
        parentElement: null,
        scrollTop: 0,
        scrollHeight: 2000,
        get clientHeight() {
            return layout.windowHeight - layout.headerBottom;
        },
        getBoundingClientRect: () => ({ top: layout.headerBottom, bottom: layout.windowHeight }),
    };
    const button = {
        parentElement: { overflowY: 'visible', parentElement: scroller },
        matches: (selector: string) => selector === ':focus-visible' && showsRing,
        getBoundingClientRect: () => {
            const top = layout.buttonTop - scroller.scrollTop;
            return { top, bottom: top + 44 };
        },
    };
    const back = { ...button };
    const body = { contains: (element: unknown) => element === button };

    beforeEach(async () => {
        await setWindow({ height: 800 });
        jest.useFakeTimers();
        jest.replaceProperty(Platform, 'OS', 'web');
        layout = { headerBottom: 100, windowHeight: 800, buttonTop: 600 };
        showsRing = true;
        scroller.scrollTop = 0;
        page = Object.assign(new EventTarget(), { activeElement: null });
        Object.assign(globalThis, {
            document: page,
            getComputedStyle: (element: { overflowY: string }) => element,
        });
    });

    afterEach(() => {
        jest.restoreAllMocks();
        jest.useRealTimers();
        delete (globalThis as { document?: unknown }).document;
        delete (globalThis as { getComputedStyle?: unknown }).getComputedStyle;
    });

    /** Focuses a control as the Tab key does. */
    function focus(control: unknown) {
        page.activeElement = control;
        page.dispatchEvent(new Event('focusin'));
    }

    /**
     * Renders the hook in something that renders on every resize, as the sheet does.
     *
     * @param minCompactScroll - Tells each render the least a compact plate needs, or null for a tall
     *   one.
     */
    function render(minCompactScroll: () => number | null = () => null) {
        return renderHook(() => {
            useWindowDimensions();
            useFocusInView({
                bodyRef: { current: body as unknown as ViewInstance },
                headerRef: { current: header as unknown as ViewInstance },
                plateHeights: { current: { tall: 100, compact: 40 } },
                minCompactScroll: minCompactScroll(),
            });
        });
    }

    /** Scrolls as the player does. */
    function scrollTo(y: number) {
        scroller.scrollTop = y;
        reportScroll();
    }

    /** Reports a scroll, which the page sees on its way down to the scroller. */
    function reportScroll() {
        page.dispatchEvent(
            Object.defineProperty(new Event('scroll'), 'target', { value: scroller }),
        );
    }

    /** Changes the window's height, along with where the page draws things. */
    async function resize(changes: Partial<typeof layout> & { windowHeight: number }) {
        Object.assign(layout, changes);
        await setWindow({ height: changes.windowHeight });
    }

    it('scrolls a control that a resize pushed out of view just far enough', async () => {
        await render();
        focus(button);

        await resize({ windowHeight: 400 });

        // It ends at 388, with 12 points under it.
        expect(scroller.scrollTop).toBe(256);
    });

    it('scrolls up to a control that ended up behind the header', async () => {
        await render();
        focus(button);
        scrollTo(480);

        await resize({ windowHeight: 700, buttonTop: 500 });

        expect(scroller.scrollTop).toBe(388);
    });

    it('leaves the scroller alone when the control still shows', async () => {
        await render();
        focus(button);
        scrollTo(300);

        await resize({ windowHeight: 400 });

        expect(scroller.scrollTop).toBe(300);
    });

    it('leaves a control that the player had scrolled out of view', async () => {
        await render();
        focus(button);
        scrollTo(560);

        await resize({ windowHeight: 400 });

        expect(scroller.scrollTop).toBe(560);
    });

    it('leaves a control that only a click focused, which shows no ring', async () => {
        await render();
        showsRing = false;
        focus(button);

        await resize({ windowHeight: 400 });

        expect(scroller.scrollTop).toBe(0);
    });

    it('leaves the scroller alone for a control in the header', async () => {
        await render();
        focus(button);
        focus(back);

        await resize({ windowHeight: 400 });

        expect(scroller.scrollTop).toBe(0);
    });

    it('goes by how things were before the resize, not a scroll that it caused', async () => {
        await render();
        focus(button);

        await act(async () => {
            layout.windowHeight = 400;
            Dimensions.set({ window: { ...Dimensions.get('window'), height: 400 } });
            scrollTo(5);
        });

        expect(scroller.scrollTop).toBe(256);
    });

    it('lets the player scroll away while a resize settles', async () => {
        const { rerender } = await render();
        focus(button);
        await resize({ windowHeight: 400 });

        scrollTo(700);
        await rerender(undefined);

        expect(scroller.scrollTop).toBe(700);

        await resize({ windowHeight: 300 });

        expect(scroller.scrollTop).toBe(700);
    });

    it('lets the player scroll away just before a resize that is reported first', async () => {
        await render();
        focus(button);

        scroller.scrollTop = 700;
        await resize({ windowHeight: 400 });

        expect(scroller.scrollTop).toBe(700);
    });

    it('looks after a control that takes focus while a resize settles', async () => {
        await render();
        focus(back);
        await resize({ windowHeight: 700 });
        focus(button);

        await resize({ windowHeight: 400 });

        expect(scroller.scrollTop).toBe(256);
    });

    it('keeps showing the control after a size with no room for it', async () => {
        await render();
        focus(button);
        await resize({ windowHeight: 120 });
        await act(async () => jest.advanceTimersByTime(100));

        await resize({ windowHeight: 400 });

        expect(button.getBoundingClientRect().top).toBeGreaterThanOrEqual(100);

        expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(400);
    });

    it.each([
        ['only as far as a smaller plate needs', 70, 186],
        ['no higher than where the plate would grow back', 250, 17],
    ])('scrolls %s once it shrinks', async (_where, shrinksBy, expected) => {
        let minCompactScroll: number | null = null;
        const { rerender } = await render(() => minCompactScroll);
        focus(button);
        await resize({ windowHeight: 400 });

        expect(scroller.scrollTop).toBe(256);

        layout.buttonTop -= shrinksBy;
        layout.headerBottom -= 60;
        minCompactScroll = 17;
        await rerender(undefined);

        expect(scroller.scrollTop).toBe(expected);
    });

    it.each([
        ['stays there while a taller plate would hide the control', 640, 17],
        ['goes back once there is room for a taller plate', 720, 0],
    ])('%s', async (_what, windowHeight, expected) => {
        // The button ends at 600 under a compact plate, and at 660 under a tall one.
        Object.assign(layout, { headerBottom: 40, buttonTop: 556 });
        await render(() => 17);
        focus(button);
        await resize({ windowHeight: 620 });

        expect(scroller.scrollTop).toBe(17);

        // `useSectionScroll` goes back to the section's place first.
        scroller.scrollTop = 0;
        page.dispatchEvent(new Event('focusin'));
        await resize({ windowHeight });

        expect(scroller.scrollTop).toBe(expected);
    });

    it('never goes back to a tall plate that has just hidden the control', async () => {
        let minCompactScroll: number | null = null;
        const { rerender } = await render(() => minCompactScroll);
        focus(button);
        // The heights say that a tall plate would leave the control showing. They can be out of date.
        await resize({ windowHeight: 640 });

        expect(scroller.scrollTop).toBe(16);

        Object.assign(layout, { headerBottom: 40, buttonTop: 500 });
        minCompactScroll = 17;
        await rerender(undefined);

        expect(scroller.scrollTop).toBe(17);
    });

    it('follows a control that late text pushes down without the sheet rendering', async () => {
        await render();
        focus(button);
        await resize({ windowHeight: 400 });

        await act(async () => jest.advanceTimersByTime(40));
        layout.buttonTop += 50;
        await act(async () => jest.advanceTimersByTime(40));

        expect(scroller.scrollTop).toBe(306);

        await act(async () => jest.advanceTimersByTime(100));
        layout.buttonTop += 50;
        await act(async () => jest.advanceTimersByTime(100));

        expect(scroller.scrollTop).toBe(306);
    });

    it('shows the control again when the plate changes in reply, but not later on', async () => {
        const { rerender } = await render();
        focus(button);
        await resize({ windowHeight: 400 });

        layout.buttonTop += 50;
        await rerender(undefined);

        expect(scroller.scrollTop).toBe(306);

        await act(async () => jest.advanceTimersByTime(120));
        layout.buttonTop += 50;
        await rerender(undefined);

        expect(scroller.scrollTop).toBe(306);
    });

    describe('when the last resize settles during the next one, as while dragging the window', () => {
        beforeEach(async () => {
            const { width } = Dimensions.get('window');
            setViewport(width, 800);
            await render();
            focus(button);
            setViewport(width, 400);
            await resize({ windowHeight: 400 });
        });

        afterEach(() => {
            delete (globalThis as { visualViewport?: unknown }).visualViewport;
        });

        /** Sets the page's size, which a browser does before it tells of it. */
        function setViewport(width: number, height: number) {
            Object.assign(globalThis, { visualViewport: { width, height, scale: 1 } });
        }

        it('keeps the control in view if the new size has been reported', async () => {
            await act(async () => {
                setViewport(Dimensions.get('window').width, 300);
                layout.windowHeight = 300;
                Dimensions.set({ window: { ...Dimensions.get('window'), height: 300 } });
                jest.advanceTimersByTime(100);
            });

            expect(button.getBoundingClientRect().bottom).toBe(288);
        });

        it('keeps the control in view if only the layout has the new size', async () => {
            setViewport(Dimensions.get('window').width, 300);
            layout.windowHeight = 300;
            await act(async () => jest.advanceTimersByTime(100));

            await resize({ windowHeight: 300 });

            expect(button.getBoundingClientRect().bottom).toBe(288);
        });
    });

    it('keeps the control in view through several resizes', async () => {
        await render();
        focus(button);

        for (const windowHeight of [400, 300, 250]) {
            await resize({ windowHeight });

            expect(button.getBoundingClientRect().bottom).toBe(windowHeight - 12);
        }
    });
});
