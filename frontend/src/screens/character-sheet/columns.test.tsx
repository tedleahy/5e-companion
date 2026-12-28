import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Dimensions, Platform, ScrollView, StyleSheet } from 'react-native';

import type { CharacterSheet, SheetWarning } from '@/api/character-sheet';
import type { SheetTab } from '@/components/sheet-tabs';
import { renderWithQuery } from '@/test-utils/render-with-query';
import {
    refreshSheet,
    settle,
    startSheetApi,
    stopSheetApi,
    type SheetApi,
} from '@/test-utils/sheet-api';
import { loadSheetFixture, withoutSpells } from '@/test-utils/sheet-fixtures';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from './index';

let api: SheetApi;

beforeEach(async () => {
    api = startSheetApi();
    await setWindow({ width: 820, fontScale: 1 });
});

afterEach(stopSheetApi);

/** Opens a sheet in a window `width` points wide. */
async function open(
    nextSheet: 'brenna' | 'thorn' | CharacterSheet,
    width: number,
    initialTab?: SheetTab,
) {
    const sheet = typeof nextSheet === 'string' ? loadSheetFixture(nextSheet) : nextSheet;
    api.sheets[sheet.id] = sheet;
    await setWindow({ width });
    const view = await renderWithQuery(
        <CharacterSheetScreen id={sheet.id} initialTab={initialTab} />,
    );
    await settle();
    return view;
}

/** The section each column shows, from left to right. */
function columns() {
    return screen
        .queryAllByTestId(/^sheet-column-/)
        .map(({ props }) => props.testID.replace('sheet-column-', ''));
}

const column = (section: SheetTab) => screen.getByTestId(`sheet-column-${section}`);

const tab = (section: SheetTab) => screen.getByTestId(`sheet-tab-${section}`);

it.each([
    ['a caster', 'brenna', 820, undefined, ['play', 'spells']],
    ['a non-caster', 'thorn', 1180, undefined, ['play', 'stats']],
    ['a caster', 'brenna', 1440, undefined, ['play', 'stats', 'spells']],
    ['a non-caster', 'thorn', 1440, undefined, ['play', 'stats', 'gear']],
    ['a Gear link', 'brenna', 820, 'gear', ['play', 'gear']],
    ['a Spells link without spells', 'thorn', 820, 'spells', ['play', 'stats']],
    ['a Stats link', 'brenna', 1440, 'stats', ['play', 'stats', 'spells']],
] as const)(
    'opens %s, %s, in a %i-point window',
    async (_case, name, width, initialTab, expected) => {
        await open(name, width, initialTab);

        expect(columns()).toEqual(expected);

        expect(tab(expected[expected.length - 1])).toHaveProp('accessibilityState', {
            selected: true,
        });

        // Its own section, not just its name.
        expect(
            within(column('play')).getByRole('heading', { name: 'Resources' }),
        ).toBeOnTheScreen();
    },
);

it.each([
    [820, 16, 16],
    [1440, 22, 24],
])(
    'centers equal columns at up to 1440 points in a %i-point window',
    async (width, paddingHorizontal, columnGap) => {
        await open('brenna', width);

        expect(screen.getByTestId('sheet-body')).toHaveStyle({
            maxWidth: 1440,
            alignSelf: 'center',
            paddingHorizontal,
            columnGap,
        });

        for (const section of columns() as SheetTab[]) {
            expect(column(section)).toHaveStyle({ flexGrow: 1, flexShrink: 1, width: 0 });

            expect(column(section).props.contentContainerStyle).toMatchObject({
                paddingTop: 17,
                paddingHorizontal: 12,
                paddingBottom: 16,
                gap: 13,
            });
        }
    },
);

it('keeps the tall plate and the strip out of the columns, and still as one scrolls', async () => {
    await open('brenna', 1440);

    await fireEvent.scroll(column('stats'), {
        nativeEvent: {
            contentOffset: { x: 0, y: 400 },
            contentSize: { width: 430, height: 1700 },
            layoutMeasurement: { width: 430, height: 700 },
        },
    });

    expect(screen.getByTestId('sheet-plate-wide')).toBeOnTheScreen();

    expect(screen.queryByTestId('sheet-plate-compact')).toBeNull();

    // The phone's scroller goes around everything, so it must not move with a finger.
    expect(screen.getByTestId('sheet-scroll')).toHaveProp('scrollEnabled', false);

    for (const section of columns() as SheetTab[]) {
        expect(within(column(section)).queryByTestId('sheet-header')).toBeNull();
    }
});

// Jest has no layout, and these heights are what make the columns scroll instead of growing the page.
it('holds the columns to the space under the header, and lets a phone sheet grow', async () => {
    await open('brenna', 820);
    const scrollContent = () =>
        StyleSheet.flatten(screen.getByTestId('sheet-scroll').props.contentContainerStyle);

    expect(scrollContent()).toMatchObject({ height: '100%' });

    expect(screen.getByTestId('sheet-body')).toHaveStyle({ flexGrow: 1, height: 0 });

    await setWindow({ width: 390 });

    expect(scrollContent()).toMatchObject({ flexGrow: 1 });

    expect(scrollContent().height).toBeUndefined();

    expect(screen.getByTestId('sheet-body')).not.toHaveStyle({ height: 0 });
});

it('leaves pinch zoom working in a browser, which a disabled scroller would block', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('brenna', 820);

    expect(screen.getByTestId('sheet-scroll')).toHaveProp('scrollEnabled', true);
});

it('gives a newly chosen tab a new scroller and leaves the other columns in place', async () => {
    await open('brenna', 1440);
    const [play, stats, spells] = [column('play'), column('stats'), column('spells')];

    await fireEvent.press(tab('gear'));

    expect(columns()).toEqual(['play', 'stats', 'gear']);

    expect(column('gear')).not.toBe(spells);

    expect(column('play')).toBe(play);

    expect(column('stats')).toBe(stats);
});

it('names each column, and ties the selected tab to its panel', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('brenna', 1440);

    expect(column('play')).toHaveProp('role', 'group');

    expect(column('play')).toHaveProp('aria-label', 'Play');

    expect(column('stats')).toHaveProp('role', 'group');

    expect(column('stats')).toHaveProp('aria-label', 'Stats');

    expect(column('spells')).toHaveProp('role', 'tabpanel');

    expect(column('spells')).toHaveProp('aria-label', 'Spells');

    expect(column('spells').props.id).toBeTruthy();

    expect(tab('spells')).toHaveProp('aria-controls', column('spells').props.id);

    // A tab that isn't selected has no panel to point to.
    expect(tab('gear').props['aria-controls']).toBeUndefined();
});

it("ties a phone's selected tab to its panel", async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('brenna', 390);
    await fireEvent.press(tab('gear'));

    const panel = screen.getByLabelText('Gear');

    expect(panel).toHaveProp('role', 'tabpanel');

    expect(panel.props.id).toBeTruthy();

    expect(tab('gear')).toHaveProp('aria-controls', panel.props.id);

    expect(tab('play').props['aria-controls']).toBeUndefined();
});

it.each([
    ['stats', 820],
    ['gear', 1440],
] as const)(
    "moves to %s in a %i-point window when a refresh drops the chosen Spells, and stays there if they're back",
    async (fallback, width) => {
        const { client } = await open('brenna', width, 'spells');

        await refreshSheet(api, client, withoutSpells(loadSheetFixture('brenna')));

        expect(columns().at(-1)).toBe(fallback);

        await refreshSheet(api, client, loadSheetFixture('brenna'));

        expect(tab('spells')).toBeOnTheScreen();

        expect(columns().at(-1)).toBe(fallback);
    },
);

it('shows warnings once and in order at the top of Play, whichever tab is selected', async () => {
    const warnings: SheetWarning[] = [
        { code: 'resource_over_maximum', lead: 'First.', detail: 'One.', target_id: 'res-1' },
        { code: 'unresolved_reference', lead: 'Second.', detail: 'Two.', target_id: 'spell-1' },
    ];
    await open({ ...loadSheetFixture('brenna'), warnings }, 820);
    const expectWarningsInPlay = () => {
        const strips = screen.getAllByTestId('warning-strip');

        expect(strips).toHaveLength(2);

        expect(strips[0]).toHaveTextContent(/^First\. One\./);

        expect(strips[1]).toHaveTextContent(/^Second\. Two\./);

        const [content] = within(column('play')).getAllByTestId(/^(warning-strip|block)$/);

        expect(content).toBe(strips[0]);
    };

    expectWarningsInPlay();

    await fireEvent.press(tab('gear'));

    expectWarningsInPlay();
});

it('ends every column clear of the system navigation bar', async () => {
    await open('brenna', 1440);

    const insets = screen.getAllByTestId('sheet-bottom-inset');

    expect(insets).toHaveLength(3);

    for (const [index, section] of (columns() as SheetTab[]).entries()) {
        expect(within(column(section)).getByTestId('sheet-bottom-inset')).toBe(insets[index]);
    }
});

it('keeps the tab, its button and its keyboard focus across every breakpoint', async () => {
    await open('brenna', 390);
    await fireEvent.press(tab('gear'));
    const gear = tab('gear');

    for (const width of [820, 1180, 1440, 390]) {
        await setWindow({ width });

        // The same button, so a browser leaves focus on it.
        expect(tab('gear')).toBe(gear);

        expect(gear).toHaveProp('accessibilityState', { selected: true });
    }

    expect(columns()).toEqual(['gear']);

    expect(screen.getByLabelText('Gear')).toHaveProp('role', 'tabpanel');
});

/** Reports that a scroller has moved, as a finger or `scrollTo` would. */
async function scroll(testID: string, y: number) {
    moveInBrowser(testID, y);
    await fireEvent.scroll(screen.getByTestId(testID), {
        nativeEvent: {
            contentOffset: { x: 0, y },
            contentSize: { width: 390, height: 1700 },
            layoutMeasurement: { width: 390, height: 812 },
        },
    });
}

/** A scroll view as Jest renders it, with what a browser would add. */
type WebScroller = { props: { testID?: string }; scrollTop: number };

let scroller: {
    /** Every move of a scroll view by the app, as `[testID, y]`. */
    moves: [string | undefined, number][];
    /** The furthest down any can go. As in a browser, less room moves them up for good. */
    room: number;
    /** How far down each is, on the web. */
    tops: Map<WebScroller, number>;
};

/** Moves a scroll view without the app doing it, on the web, once the app has looked at it. */
function moveInBrowser(testID: string, y: number) {
    const element = [...scroller.tops.keys()].findLast(({ props }) => props.testID === testID);
    if (element) scroller.tops.set(element, y);
}

// Native scrolls with `scrollTo` and the web by setting `scrollTop`, which Jest's scroll views lack.
beforeEach(() => {
    scroller = { moves: [], room: Infinity, tops: new Map() };
    jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(function (
        this: WebScroller,
        options,
    ) {
        scroller.moves.push([this.props.testID, (options as { y: number }).y]);
    });
    Object.defineProperties(ScrollView.prototype, {
        scrollTop: {
            configurable: true,
            get(this: WebScroller) {
                const top = Math.min(scroller.tops.get(this) ?? 0, scroller.room);
                scroller.tops.set(this, top);
                return top;
            },
            set(this: WebScroller, y: number) {
                const before = this.scrollTop;
                scroller.tops.set(this, y);
                if (this.scrollTop !== before) {
                    scroller.moves.push([this.props.testID, this.scrollTop]);
                }
            },
        },
        clientHeight: { configurable: true, value: 0 },
        scrollHeight: { configurable: true, get: () => scroller.room },
    });
});

afterEach(() => {
    const prototype = ScrollView.prototype as Partial<Element>;
    for (const name of ['scrollTop', 'clientHeight', 'scrollHeight'] as const) {
        Reflect.deleteProperty(prototype, name);
    }
});

/** Each move from here on, oldest first. */
function recordScrolls() {
    scroller.moves = [];
    return scroller.moves;
}

it('opens a compact phone out to the wide plate, and leaves scrolling to shrink it again', async () => {
    await open('brenna', 390);
    await scroll('sheet-scroll', 80);

    expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

    await setWindow({ width: 820 });

    expect(screen.getByTestId('sheet-plate-wide')).toBeOnTheScreen();

    await setWindow({ width: 390 });

    expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

    await scroll('sheet-scroll', 80);

    expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();
});

describe('the selected section as the window is resized', () => {
    it.each([
        ['brenna', 820, 'spells', 390],
        ['thorn', 1440, 'gear', 1180],
    ] as const)(
        'keeps the tab %s opened on at %i points, %s, at %i',
        async (name, width, section, narrower) => {
            await open(name, width);

            await setWindow({ width: narrower });

            expect(tab(section)).toHaveProp('accessibilityState', { selected: true });

            expect(columns().at(-1)).toBe(section);
        },
    );

    it.each([
        ['stats', 820, 1440],
        ['play', 390, 820],
    ] as const)(
        'goes back to %s at %i points after it was a permanent column at %i',
        async (section, width, wider) => {
            await open('brenna', width, section);

            await setWindow({ width: wider });

            expect(tab('spells')).toHaveProp('accessibilityState', { selected: true });

            expect(columns()).toContain(section);

            await setWindow({ width });

            expect(tab(section)).toHaveProp('accessibilityState', { selected: true });
        },
    );

    it('keeps a tab chosen while Stats was permanent, even the one already selected', async () => {
        await open('brenna', 820, 'stats');
        await setWindow({ width: 1440 });

        await fireEvent.press(tab('spells'));
        await setWindow({ width: 820 });

        expect(columns()).toEqual(['play', 'spells']);
    });

    it('keeps a section mounted, with what the player typed in it, across 720 points', async () => {
        await open('brenna', 390, 'gear');
        const field = screen.getByLabelText('Find an item');
        await fireEvent.changeText(field, 'dagger');

        for (const width of [820, 1440, 390]) {
            await setWindow({ width });

            expect(screen.getByLabelText('Find an item')).toBe(field);

            expect(field).toHaveDisplayValue('dagger');
        }
    });
});

describe('scroll positions as the window is resized', () => {
    beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'));

    it("moves a section's position between the phone's scroller and its column", async () => {
        await open('brenna', 390, 'gear');
        const scrolls = recordScrolls();
        await scroll('sheet-scroll', 500);

        await setWindow({ width: 820 });

        expect(scrolls).toEqual([['sheet-column-gear', 500]]);

        await scroll('sheet-column-gear', 640);
        await scroll('sheet-column-play', 90);
        await setWindow({ width: 390 });

        expect(scrolls.slice(1)).toEqual([['sheet-scroll', 640]]);
    });

    it.each([{ width: 1180 }, { width: 1440 }, { height: 400 }])(
        'puts columns that stay on screen back at their own positions, at %o',
        async (size) => {
            await open('brenna', 820, 'gear');
            await scroll('sheet-column-play', 90);
            await scroll('sheet-column-gear', 500);
            const [play, gear] = [column('play'), column('gear')];
            const scrolls = recordScrolls();

            // A browser fits the old layout to the new window before React has rendered the new one.
            await act(async () => {
                scroller.room = 40;
                Dimensions.set({ window: { ...Dimensions.get('window'), ...size } });
                scroller.room = Infinity;
            });

            expect([column('play'), column('gear')]).toEqual([play, gear]);

            expect(scrolls).toEqual([
                ['sheet-column-play', 90],
                ['sheet-column-gear', 500],
            ]);
        },
    );

    // The browser would move the column to follow whatever is at its top as text wraps.
    it('stops the browser moving a column by itself', async () => {
        await open('brenna', 820);

        expect(column('spells')).toHaveStyle({ overflowAnchor: 'none' } as object);
    });

    it('ignores where a column is between a new window size and its layout', async () => {
        await open('brenna', 820, 'gear');
        await scroll('sheet-column-gear', 60);
        const { onScroll } = column('gear').props;
        const scrolls = recordScrolls();

        await act(async () => {
            const window = Dimensions.get('window');
            scroller.room = 0;
            Dimensions.set({ window: { ...window, height: window.height + 780 } });
            scroller.room = Infinity;
            onScroll({ nativeEvent: { contentOffset: { x: 0, y: 0 } } });
        });

        expect(scrolls).toEqual([['sheet-column-gear', 60]]);
    });

    describe('when a new size has less room to scroll', () => {
        it('goes back to the place at the next size with room', async () => {
            await open('brenna', 820, 'gear');
            await scroll('sheet-column-gear', 500);
            scroller.room = 80;
            await setWindow({ width: 1180 });
            await scroll('sheet-column-gear', 80);
            const scrolls = recordScrolls();

            scroller.room = Infinity;
            await setWindow({ width: 820 });

            expect(scrolls).toEqual([['sheet-column-gear', 500]]);
        });

        it.each([
            ['scrolls', 30],
            ['clears a search that left nothing to scroll', 0],
        ])('stays where the player is once the player %s', async (_action, y) => {
            await open('brenna', 820, 'gear');
            await scroll('sheet-column-gear', 500);
            scroller.room = 80;
            await setWindow({ width: 1180 });
            await scroll('sheet-column-gear', y);
            const scrolls = recordScrolls();

            scroller.room = Infinity;
            await setWindow({ width: 820 });

            expect(scrolls).toEqual([]);
        });
    });

    it("puts a hidden section back where it was, unless it's chosen again", async () => {
        await open('brenna', 1440, 'gear');
        await scroll('sheet-column-stats', 300);
        await setWindow({ width: 1180 });
        const scrolls = recordScrolls();

        await setWindow({ width: 1440 });

        expect(scrolls).toEqual([['sheet-column-stats', 300]]);

        await setWindow({ width: 1180 });
        await fireEvent.press(tab('stats'));

        expect(scrolls.filter(([testID]) => testID === 'sheet-column-stats')).toHaveLength(1);
    });

    // React Native Web reports the end of a scroll 100 ms late, through the old handler.
    it("ignores the phone's scroller once the columns have taken over", async () => {
        await open('brenna', 390, 'gear');
        await scroll('sheet-scroll', 500);
        const { onScroll } = screen.getByTestId('sheet-scroll').props;
        await setWindow({ width: 820 });
        moveInBrowser('sheet-scroll', 0);
        const scrolls = recordScrolls();

        await act(async () => onScroll({ nativeEvent: { contentOffset: { x: 0, y: 0 } } }));
        await setWindow({ width: 390 });

        expect(scrolls).toEqual([['sheet-scroll', 500]]);
    });

    // Android fits the old layout to the new window first, which can leave less room to scroll.
    it("remembers the player's place, not one Android cut the scroller short to", async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await open('brenna', 390, 'gear');
        await scroll('sheet-scroll', 500);
        await fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
            nativeEvent: {
                contentOffset: { x: 0, y: 200 },
                contentSize: { width: 820, height: 1200 },
                layoutMeasurement: { width: 820, height: 1000 },
            },
        });
        const scrolls = recordScrolls();

        await setWindow({ width: 820 });
        await fireEvent(column('gear'), 'contentSizeChange', 390, 1700);

        expect(scrolls).toEqual([['sheet-column-gear', 500]]);
    });

    // Searching can leave less to scroll too. Clearing the search doesn't scroll back down.
    it('goes to the top after a search that left nothing to scroll', async () => {
        await open('brenna', 390, 'gear');
        await scroll('sheet-scroll', 500);
        moveInBrowser('sheet-scroll', 0);
        await fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
            nativeEvent: {
                contentOffset: { x: 0, y: 0 },
                contentSize: { width: 390, height: 700 },
                layoutMeasurement: { width: 390, height: 812 },
            },
        });
        const scrolls = recordScrolls();

        await setWindow({ width: 820 });

        expect(scrolls).toEqual([]);
    });

    it('still waits for room when Android goes back to a width it has scrolled at before', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await open('brenna', 390, 'gear');
        await scroll('sheet-scroll', 500);
        await setWindow({ width: 820 });
        await scroll('sheet-column-gear', 500);
        await setWindow({ width: 390 });
        const scrolls = recordScrolls();

        await fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
            nativeEvent: {
                contentOffset: { x: 0, y: 400 },
                contentSize: { width: 390, height: 1700 },
                layoutMeasurement: { width: 390, height: 1300 },
            },
        });
        await fireEvent(screen.getByTestId('sheet-scroll'), 'contentSizeChange', 390, 2000);

        expect(scrolls).toEqual([['sheet-scroll', 500]]);
    });

    it('waits on Android and iOS for layouts with room to scroll, until it gets there', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await open('brenna', 390, 'gear');
        await scroll('sheet-scroll', 500);
        const scrolls = recordScrolls();
        const layOut = (height: number) =>
            fireEvent(column('gear'), 'layout', { nativeEvent: { layout: { height } } });

        await setWindow({ width: 820 });

        expect(scrolls).toEqual([]);

        // The first layout still has the phone's header height, so the column is too tall to get
        // all the way there.
        await layOut(1300);
        await fireEvent.scroll(column('gear'), {
            nativeEvent: {
                contentOffset: { x: 0, y: 400 },
                contentSize: { width: 390, height: 1700 },
                layoutMeasurement: { width: 390, height: 1300 },
            },
        });
        await layOut(1100);
        // Then the space for the navigation bar is added to the end.
        await fireEvent(column('gear'), 'contentSizeChange', 390, 1748);

        expect(scrolls).toEqual([
            ['sheet-column-gear', 500],
            ['sheet-column-gear', 500],
            ['sheet-column-gear', 500],
        ]);

        // Later layouts, such as the keyboard opening, leave the player where they are.
        await scroll('sheet-column-gear', 500);
        await layOut(700);

        expect(scrolls).toHaveLength(3);
    });

    it.each([
        ['sheet-column-gear', 390, 820],
        ['sheet-scroll', 820, 390],
    ])('stops moving %s once the player touches it', async (testID, from, to) => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await open('brenna', from, 'gear');
        await scroll(from === 390 ? 'sheet-scroll' : 'sheet-column-gear', 500);
        const scrolls = recordScrolls();
        await setWindow({ width: to });

        await fireEvent(screen.getByTestId(testID), 'touchStart');
        // Such as when they press Show all on a note.
        await fireEvent(screen.getByTestId(testID), 'contentSizeChange', 390, 2000);

        expect(scrolls).toEqual([]);
    });
});

it('leaves room for focus rings at both ends of what scrolls', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('brenna', 820);

    expect(column('play')).toHaveStyle({ scrollPaddingTop: 12, scrollPaddingBottom: 12 } as object);

    await setWindow({ width: 390 });

    expect(screen.getByTestId('sheet-scroll')).toHaveStyle({ scrollPaddingBottom: 12 } as object);
});
