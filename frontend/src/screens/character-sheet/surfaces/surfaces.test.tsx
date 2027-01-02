import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, BackHandler, Platform, ScrollView, StyleSheet } from 'react-native';

import { SurfaceExercise } from '@/screens/component-library-surfaces';
import { activeCondition } from '@/test-utils/active-condition';
import { settle, startSheetApi, stopSheetApi } from '@/test-utils/sheet-api';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { SIDE_INSETS, withSideInsets } from '@/test-utils/side-insets';
import { mockWebPage, type WebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

const BRENNA = {
    ...loadSheetFixture('brenna'),
    conditions: [activeCondition('poisoned', 'Poisoned')],
    exhaustion_level: 1,
};
const CONDITION = /^Condition\. Open status/;

beforeEach(async () => {
    startSheetApi();
    await setWindow({ width: 820, height: 1180, fontScale: 1 });
});

afterEach(stopSheetApi);

async function open(width: number, sheet = BRENNA) {
    await setWindow({ width });
    await render(<SurfaceExercise sheet={sheet} />);
    await settle();
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.press(button(name));
/** Opens a roll over Rest, for the two dice the fake API previews. */
async function openRoll() {
    await press('One more');
    await press('One more');
    await settle();
    await press('I rolled');
}
/** Enters both dice and accepts them. */
async function acceptRoll() {
    await press('6');
    await press('5');
    await press('Use this roll');
}
/** The open surfaces that can be reached, innermost last. */
const dialogs = () =>
    screen
        .queryAllByLabelText(/^(Hit points|Status|Rest|Spend hit dice)$/)
        .filter(({ props }) => props.role === 'dialog');
const surfaces = () => dialogs().map(({ props }) => props['aria-label']);
/** Reports that the phone's modal on top has opened, as Android and iOS do. */
const showModal = () => fireEvent(dialogs().at(-1)!, 'show');
const isExpanded = (name: string | RegExp) => button(name).props.accessibilityState.expanded;

/** Scrolls a phone's page far enough for the compact plate. */
const shrinkPlate = () =>
    fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
        nativeEvent: {
            contentOffset: { y: 200 },
            contentSize: { height: 2000 },
            layoutMeasurement: { height: 812 },
        },
    });

describe('opening a surface', () => {
    it.each([
        ['tall', 390, 812],
        ['compact', 390, 812],
        ['wide', 820, 1180],
        ['short wide', 844, 390],
    ])('works from the %s plate, and rings the control', async (plate, width, height) => {
        await setWindow({ height });
        await open(width);
        if (plate === 'compact') await shrinkPlate();
        const openers: [string | RegExp, string][] = [
            [/^31\/44/, 'Hit points'],
            ...(plate === 'tall' || plate === 'wide'
                ? ([
                      ['Poisoned, open status', 'Status'],
                      ['Exhaustion 1, open status', 'Status'],
                      ['Inspired, open status', 'Status'],
                  ] as [string | RegExp, string][])
                : ([[/^Poisoned \+1/, 'Status']] as [RegExp, string][])),
            [CONDITION, 'Status'],
            ...(plate === 'compact' ? [] : ([['Rest', 'Rest']] as [string, string][])),
        ];

        for (const [opener, title] of openers) {
            expect(isExpanded(opener)).toBe(false);

            await press(opener);

            expect(surfaces()).toEqual([title]);

            // The modal hides the plate from this query, which is right for the player too.
            const control = screen.getByRole('button', {
                name: opener,
                includeHiddenElements: true,
            });

            expect(control.props.accessibilityState.expanded).toBe(true);

            const ringed = { expanded: true, includeHiddenElements: true };

            expect(screen.getAllByRole('button', ringed)).toHaveLength(1);

            expect(control).toHaveStyle({ boxShadow: expect.stringMatching(/^inset/) });

            await fireEvent.press(screen.getByRole('button', { name: /^(Close|Back)$/ }));

            expect(surfaces()).toEqual([]);

            expect(isExpanded(opener)).toBe(false);
        }
    });

    it('leaves the concentration mark for spell detail', async () => {
        await open(820);
        await press(/^Concentrating: Hex/);

        expect(surfaces()).toEqual([]);
    });

    it('does nothing for a control without a pad', async () => {
        await open(820);
        await fireEvent.press(screen.getByRole('tab', { name: 'Gear' }));
        await press('112 Gold');

        expect(isExpanded('112 Gold')).toBe(false);
    });

    it.each([
        [390, 'Rest', 'pushed-screen'],
        [390, /^31\/44/, 'bottom-sheet'],
    ])('uses the container a phone pad asks for, at %i', async (width, opener, container) => {
        await open(width);
        await press(opener);

        expect(screen.getByTestId(container)).toBeOnTheScreen();
    });

    // The browser checks see it wrap, but a browser has no text size to raise.
    it('has no room for a switch beside the name on a short push at double text size', async () => {
        await setWindow({ height: 450, fontScale: 2 });
        await open(360);
        await press('Rest');
        const header = screen.getByTestId('surface-header');
        const [name, extra] = header.children.map((part) => {
            const { style } = (part as typeof header).props;
            return Number(StyleSheet.flatten(style).minWidth);
        });

        expect(header).toHaveStyle({ flexWrap: 'wrap' });

        expect(name + extra).toBeGreaterThan(360);

        // Each has to fit a line of its own on the narrowest phone.
        expect(Math.max(name, extra)).toBeLessThanOrEqual(320 - 2 * 12);
    });

    // A panel leaves the name showing on the plate. A push covers the plate.
    it.each([
        [390, 812],
        [650, 450],
    ])('names the character on a push and keeps its footer still, at %i by %i', async (...size) => {
        const [width, height] = size;
        await setWindow({ height });
        await open(width);
        await press('Rest');
        await settle();
        const header = within(screen.getByTestId('surface-header'));

        expect(header.getByRole('button', { name: 'Back' })).toBeOnTheScreen();

        expect(header.getByRole('heading', { name: 'Rest' })).toBeOnTheScreen();

        expect(header.getByText(BRENNA.name)).toBeOnTheScreen();

        const action = { name: 'Take a short rest' };

        expect(
            within(screen.getByTestId('surface-footer')).getByRole('button', action),
        ).toBeOnTheScreen();

        expect(within(screen.getByTestId('surface-body')).queryByRole('button', action)).toBeNull();
    });
});

describe('the side panel', () => {
    // Half the gap before the last column, that column, and what's right of it.
    it.each([
        [720, 360, 0],
        [820, 410, 0],
        [1024, 512, 0],
        [1280, 430, 0],
        [1440, 484, 0],
        [1920, 724, 240],
    ])('covers the last column at %i', async (width, expected, endInset) => {
        await open(width);
        await press('Rest');

        expect(dialogs()[0]).toHaveStyle({ width: expected });

        // Past the widest row only the backgrounds go on.
        expect(screen.getByTestId('surface-footer')).toHaveStyle({ marginRight: endInset });
    });

    it('keeps its contents clear of a camera cutout', async () => {
        await setWindow({ width: 844, height: 390 });
        await render(withSideInsets(<SurfaceExercise sheet={BRENNA} />));
        await settle();
        await press('Rest');
        const column = (844 - SIDE_INSETS.left - SIDE_INSETS.right - 3 * 16) / 2;

        expect(dialogs()[0]).toHaveStyle({
            width: SIDE_INSETS.right + 16 + column + 8,
        });

        expect(screen.getByTestId('surface-footer')).toHaveStyle({
            marginRight: SIDE_INSETS.right,
        });
    });

    it.each([
        ['below the strip on a tablet', 820, 165],
        ['over the tabs on desktop', 1440, 100],
    ])('starts %s', async (_place, width, top) => {
        await open(width);
        for (const [id, height] of [
            ['sheet-plate-slot', 100],
            ['sheet-header', 160],
        ] as const) {
            await fireEvent(screen.getByTestId(id), 'layout', {
                nativeEvent: { layout: { height } },
            });
        }
        await press('Rest');

        expect(dialogs()[0]).toHaveStyle({ top });

        expect(screen.queryAllByTestId(/^sheet-tab-/)).toHaveLength(width === 820 ? 4 : 0);
    });

    it('covers the last column and no other', async () => {
        const reachable = () =>
            ['play', 'stats', 'spells'].filter(
                (section) =>
                    within(screen.getByTestId(`sheet-column-${section}`)).queryAllByRole('heading')
                        .length > 0,
            );
        await open(1440);

        expect(reachable()).toEqual(['play', 'stats', 'spells']);

        await press('Rest');

        expect(reachable()).toEqual(['play', 'stats']);

        await press('Close');

        expect(reachable()).toEqual(['play', 'stats', 'spells']);
    });

    it('closes when a tab is chosen', async () => {
        await open(820);
        await press('Rest');
        await fireEvent.press(screen.getByRole('tab', { name: 'Gear' }));

        expect(surfaces()).toEqual([]);

        expect(screen.getByRole('tab', { name: 'Gear' })).toBeSelected();
    });

    it('gives focus to a tab that closes it on Android, and only then', async () => {
        const platform = jest.replaceProperty(Platform, 'OS', 'android');
        const frame = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => {
            run(0);
            return 1;
        });
        const focus = jest
            .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
            .mockImplementation(() => {});
        const pressTab = async (name: string) => fireEvent.press(screen.getByRole('tab', { name }));
        await open(820);
        await pressTab('Stats');

        expect(focus).not.toHaveBeenCalled();

        await press('Rest');
        await pressTab('Gear');

        expect(focus).toHaveBeenLastCalledWith(
            expect.objectContaining({
                props: expect.objectContaining({ testID: 'sheet-tab-gear' }),
            }),
            'focus',
        );

        for (const mock of [frame, focus]) mock.mockRestore();
        platform.restore();
    });

    it('is replaced by what another control opens', async () => {
        await open(820);
        await press('Rest');
        await press(/^31\/44/);

        expect(surfaces()).toEqual(['Hit points']);

        expect(isExpanded('Rest')).toBe(false);
    });

    it("keeps a covered column's length on Android, so that it stays where it's scrolled to", async () => {
        const platform = jest.replaceProperty(Platform, 'OS', 'android');
        await open(820);
        const column = within(screen.getByTestId('sheet-column-spells'));
        const space = () => column.getByTestId('column-space');
        await fireEvent(space(), 'layout', { nativeEvent: { layout: { height: 1400 } } });
        await press('Rest');

        expect(space()).toHaveStyle({ height: 1400 });

        await press('Close');

        // Free to grow again.
        expect(space()).not.toHaveStyle({ height: 1400 });

        platform.restore();
    });
});

describe('a resize with a surface open', () => {
    it('keeps what was typed, the tab and a nested surface in every container', async () => {
        await open(390);
        await fireEvent.press(screen.getByRole('tab', { name: 'Gear' }));
        await press(/^31\/44/);
        await press('5 more');

        for (const width of [820, 1024, 1280, 820, 390]) {
            await setWindow({ width });

            expect(surfaces()).toEqual(['Hit points']);

            expect(button('Apply 5 damage')).toBeOnTheScreen();
        }

        await press('Close');

        expect(screen.getByRole('tab', { name: 'Gear' })).toBeSelected();

        await press('Rest');
        await showModal();
        await openRoll();
        await press('6');
        // Not the one it would move on to.
        await press('First die, 6, d8');
        await setWindow({ width: 820 });

        expect(surfaces()).toEqual(['Spend hit dice']);

        await press('3');

        expect(button('First die, 3, d8')).toBeOnTheScreen();

        // Opening both at once could put the first pad on top.
        await setWindow({ width: 390 });

        expect(surfaces()).toEqual(['Rest']);

        await showModal();

        expect(surfaces()).toEqual(['Rest', 'Spend hit dice']);

        // And on from there, to the second.
        await press('5');

        expect(button('First die, 3, d8')).toBeOnTheScreen();

        expect(button('Second die, 5, d8')).toBeOnTheScreen();
    });
});

describe("a pad's place across 720", () => {
    const BODIES = { 390: 'bottom-sheet-body', 820: 'surface-body' } as const;
    /** What the scroller's handlers get once it has a size. */
    const layOut = async (width: keyof typeof BODIES, height: number, content: number) => {
        const body = screen.getByTestId(BODIES[width]);
        await fireEvent(body, 'layout', { nativeEvent: { layout: { width, height } } });
        await fireEvent(body, 'contentSizeChange', width, content);
    };
    /** Reports a scroller as 400 points tall with 900 to show, on a phone, or 300 with 500 in a panel. */
    const scroll = (width: keyof typeof BODIES, y: number, measuredWidth: number = width) =>
        fireEvent(screen.getByTestId(BODIES[width]), 'scroll', {
            nativeEvent: {
                contentOffset: { y },
                contentSize: { height: width === 390 ? 900 : 500 },
                layoutMeasurement: { width: measuredWidth, height: width === 390 ? 400 : 300 },
            },
        });
    it('is as far down as it was, though the text wraps differently', async () => {
        const moves: number[] = [];
        const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(function (
            this: { props: { testID?: string } },
            options,
        ) {
            // The page behind scrolls too.
            if (this.props.testID !== 'sheet-scroll') moves.push((options as { y: number }).y);
        });
        await open(390);
        await press(/^31\/44/);
        await layOut(390, 400, 900);
        await scroll(390, 250);
        // Android cuts the old scroller short as the window changes, before the panel replaces it.
        await scroll(390, 500, 820);
        await setWindow({ width: 820 });
        // The panel is measured under the phone's plate first.
        await layOut(820, 100, 500);
        await layOut(820, 300, 500);

        expect(moves).toEqual([200, 100]);

        // Android rounds to whole pixels, which would lose the place where there's little to scroll.
        await scroll(820, 100.4);
        await setWindow({ width: 390 });
        await layOut(390, 400, 900);

        expect(moves.at(-1)).toBe(250);

        // From here on the player moves it, and its size can change.
        await scroll(390, 300);
        await layOut(390, 350, 1000);

        expect(moves).toHaveLength(3);

        await press('Close');
        await press(/^31\/44/);
        await layOut(390, 400, 900);

        expect(moves).toHaveLength(3);

        scrollTo.mockRestore();
    });

    it('stays put as its contents grow before the player scrolls', async () => {
        const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
        await open(390);
        await press(/^31\/44/);
        await layOut(390, 400, 900);
        await scroll(390, 250);
        await setWindow({ width: 820 });
        await layOut(820, 300, 500);
        scrollTo.mockClear();
        await fireEvent(screen.getByTestId('surface-body'), 'contentSizeChange', 820, 700);

        expect(scrollTo).not.toHaveBeenCalled();

        scrollTo.mockRestore();
    });
});

// The first key pressed in a modal makes Android focus something in the page behind it too.
describe('the page behind a pad, on Android', () => {
    // Jest's views all share this one.
    const { setNativeProps } = ScrollView.prototype as unknown as { setNativeProps: jest.Mock };
    /** Whether the page would scroll to what Android focuses in it, as it was last told. */
    const follows = () =>
        setNativeProps.mock.calls
            .map(([change]) => change.scrollsChildToFocus)
            .filter((value) => value !== undefined)
            .at(-1);
    let platform: { restore: () => void };
    beforeEach(() => {
        platform = jest.replaceProperty(Platform, 'OS', 'android');
        setNativeProps.mockClear();
    });
    afterEach(() => platform.restore());

    it("doesn't follow focus until the pad has gone", async () => {
        await open(820);
        await press(/^31\/44/);

        expect(follows()).toBe(false);

        // Crossing 720 gives the pad another container.
        await setWindow({ width: 390 });

        expect(follows()).toBe(false);

        // Nothing gets focus back this way.
        await setWindow({ width: 820 });
        await fireEvent.press(screen.getByRole('tab', { name: 'Gear' }));

        expect(surfaces()).toEqual([]);

        expect(follows()).toBe(true);
    });

    it.each([390, 820])("doesn't follow focus while one pad is left, at %i", async (width) => {
        // Giving focus back takes a couple of frames.
        const close = async (name: string) => {
            await press(name);
            await act(() => jest.advanceTimersByTimeAsync(50));
        };
        await open(width);
        await press('Rest');
        await showModal();
        await openRoll();
        await acceptRoll();
        await act(() => jest.advanceTimersByTimeAsync(50));

        expect(surfaces()).toEqual(['Rest']);

        expect(follows()).toBe(false);

        await close(width === 390 ? 'Back' : 'Close');

        expect(surfaces()).toEqual([]);

        expect(follows()).toBe(true);
    });
});

describe('a nested surface', () => {
    it.each([390, 820])('goes back to the first one as it was, at %i', async (width) => {
        await open(width);
        await press('Rest');
        await showModal();
        await openRoll();

        expect(surfaces().at(-1)).toBe('Spend hit dice');

        // A phone's modals hide each other natively, and a covered panel hides itself.
        expect(surfaces()).toHaveLength(width === 390 ? 2 : 1);

        await acceptRoll();

        expect(surfaces()).toEqual(['Rest']);

        expect(button('Change 2d8 + 4, rolled 6 and 5')).toBeOnTheScreen();
    });

    it('closes first for Android Back', async () => {
        const platform = jest.replaceProperty(Platform, 'OS', 'android');
        const handlers: (() => boolean)[] = [];
        const listen = jest
            .spyOn(BackHandler, 'addEventListener')
            .mockImplementation((_event, handler) => {
                handlers.push(handler as () => boolean);
                return {
                    remove: () => handlers.splice(handlers.indexOf(handler as any), 1),
                } as any;
            });
        // Android asks the newest one first.
        const goBack = () => act(async () => void handlers.at(-1)?.());
        await open(820);
        await press('Rest');
        await openRoll();
        await goBack();

        expect(surfaces()).toEqual(['Rest']);

        await goBack();

        expect(surfaces()).toEqual([]);

        listen.mockRestore();
        platform.restore();
    });
});

describe('focus on the web', () => {
    let page: WebPage;
    beforeEach(() => {
        page = mockWebPage();
    });
    afterEach(() => page.restore());

    const control = () => page.focusedAttribute('data-plate-control');
    const pressFocused = async (testId: string, name: string | RegExp) => {
        page.focusOn(testId);
        await press(name);
    };
    const pressEscape = async () => fireEvent(dialogs().at(-1)!, 'keyDown', { key: 'Escape' });

    it('goes to the same control on whichever plate is showing at the end', async () => {
        await open(820);
        await pressFocused('[data-plate-control="hit-points"]', /^31\/44/);

        expect(page.focusedAttribute('aria-label')).toBe('Close');

        await setWindow({ height: 390 });
        await press('Close');

        expect(control()).toBe('hit-points');
    });

    it('goes to the opener after a plate that had no room for it', async () => {
        await setWindow({ height: 812 });
        await open(390, loadSheetFixture('brenna'));
        await pressFocused('[data-plate-control="condition"]', CONDITION);
        // Turned to landscape, where the only mark is for concentration, and back.
        await setWindow({ width: 844, height: 390 });
        await setWindow({ width: 390, height: 812 });
        await press('Close');

        expect(control()).toBe('condition');
    });

    it('goes into Status again when another control opens it', async () => {
        await open(820);
        await pressFocused('[data-plate-status="inspiration"]', 'Inspired, open status');
        await pressFocused('[data-plate-control="condition"]', CONDITION);

        expect(page.focusedAttribute('aria-label')).toBe('Close');

        expect(isExpanded(CONDITION)).toBe(true);

        await pressFocused('[data-plate-status="exhaustion"]', 'Exhaustion 1, open status');

        await pressEscape();

        expect(surfaces()).toEqual([]);

        expect(page.focusedAttribute('data-plate-status')).toBe('exhaustion');
    });

    it('goes into a surface again when another control replaces it and what it opened', async () => {
        await open(820);
        await pressFocused('[data-plate-control="rest"]', 'Rest');
        await openRoll();
        await pressFocused('[data-plate-control="hit-points"]', /^31\/44/);

        expect(surfaces()).toEqual(['Hit points']);

        expect(page.focusedAttribute('aria-label')).toBe('Close');
    });

    it('stays where it is when the opener is pressed again', async () => {
        await open(820);
        await pressFocused('[data-plate-control="rest"]', 'Rest');
        await openRoll();
        await pressFocused('[data-plate-control="rest"]', 'Rest');

        expect(surfaces().at(-1)).toBe('Spend hit dice');

        expect(control()).toBe('rest');
    });

    it.each([
        ['at a normal text size, where another mark shows', 1],
        ['at double text size, where no mark does', 2],
    ])('goes to the plus on a compact plate without the opener, %s', async (_when, fontScale) => {
        await setWindow({ height: 812 });
        await open(390);
        await pressFocused('[data-plate-status="exhaustion"]', 'Exhaustion 1, open status');
        await setWindow({ width: 844, height: 390, fontScale });

        expect(screen.getAllByRole('button', { expanded: true })).toEqual([button(CONDITION)]);

        await press('Close');

        expect(control()).toBe('condition');
    });

    it('stays in the sheet when nothing replaces the opener', async () => {
        await setWindow({ height: 812 });
        await open(390);
        await pressFocused('[data-plate-control="rest"]', 'Rest');
        // The phone's compact plate has no Rest.
        await shrinkPlate();
        await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

        expect(page.focusedAttribute('data-testid')).toBe('sheet-body');
    });

    it('stays on a tab that closes the panel', async () => {
        await open(820);
        await press('Rest');
        page.focusOn('[data-testid="sheet-tab-gear"]');
        await fireEvent.press(screen.getByRole('tab', { name: 'Gear' }));

        expect(page.focusedAttribute('data-testid')).toBe('sheet-tab-gear');
    });

    it('goes back to what opened a nested surface, then to the first opener', async () => {
        await open(820);
        await pressFocused('[data-plate-control="rest"]', 'Rest');
        await openRoll();

        await pressEscape();

        expect(surfaces()).toEqual(['Rest']);

        expect(page.focusedAttribute('aria-label')).toBe('I rolled');

        await pressEscape();

        expect(control()).toBe('rest');
    });
});
