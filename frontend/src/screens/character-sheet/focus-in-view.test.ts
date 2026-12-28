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
        ['too tall, past the end', 300, 700, 188],
        ['too tall, from above', 50, 450, -62],
    ])('shows a control %s', (_place, top, bottom, expected) => {
        expect(distanceToShow({ top, bottom }, view)).toBe(expected);
    });

    it('keeps the top showing where the space beside a control has to give', () => {
        expect(distanceToShow({ top: 390, bottom: 434 }, { top: 344, bottom: 400 })).toBe(34);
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

    /** Renders the hook in something that renders on every resize, as the sheet does. */
    function render() {
        return renderHook(() => {
            useWindowDimensions();
            useFocusInView({
                bodyRef: { current: body as unknown as ViewInstance },
                headerRef: { current: header as unknown as ViewInstance },
            });
        });
    }

    /** Scrolls as the player does. */
    function scrollTo(y: number) {
        scroller.scrollTop = y;
        page.dispatchEvent(new Event('scroll'));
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

    it('shows the control again when the plate changes in reply, but not later on', async () => {
        const { rerender } = await render();
        focus(button);
        await resize({ windowHeight: 400 });

        layout.buttonTop += 50;
        await rerender(undefined);

        expect(scroller.scrollTop).toBe(306);

        await act(async () => jest.advanceTimersByTime(100));
        layout.buttonTop += 50;
        await rerender(undefined);

        expect(scroller.scrollTop).toBe(306);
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
