import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, View } from 'react-native';

import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { mockWebPage, type WebPage } from '@/test-utils/web-page';
import { setFontScale, setWindow } from '@/test-utils/window';
import { colors, dropShadow, fonts } from '@/theme';

import { focusRings } from './focus-ring';
import {
    hasSpellAccess,
    selectedSheetTab,
    sheetSections,
    SheetTabs,
    type SheetTab,
} from './sheet-tabs';

beforeEach(() => setWindow({ width: 390, fontScale: 1 }));

afterEach(() => {
    jest.restoreAllMocks();
});

/** Returns a list that gains the test ID of each tab as it takes focus. */
function recordFocusedTabs() {
    const testIds: (string | undefined)[] = [];
    jest.spyOn(View.prototype, 'focus').mockImplementation(function (this: {
        props?: { testID?: string };
    }) {
        testIds.push(this.props?.testID);
    });
    return testIds;
}

describe('hasSpellAccess', () => {
    it('takes either spellcasting or a spell, such as one from an item', () => {
        const { spellcasting, spells } = loadSheetFixture('brenna');

        expect(hasSpellAccess({ spellcasting, spells: [] })).toBe(true);

        expect(hasSpellAccess({ spellcasting: [], spells })).toBe(true);

        expect(hasSpellAccess({ spellcasting: [], spells: [] })).toBe(false);
    });
});

describe('sheetSections', () => {
    it.each([
        ['phone', [], ['play', 'stats', 'spells', 'gear', 'character']],
        ['tablet', ['play'], ['stats', 'spells', 'gear', 'character']],
        ['tabletLandscape', ['play'], ['stats', 'spells', 'gear', 'character']],
        ['desktop', ['play', 'stats'], ['spells', 'gear', 'character']],
    ] as const)('splits the sections on %s, with and without Spells', (layout, permanent, tabs) => {
        const keys = (hasSpells: boolean) => {
            const sections = sheetSections(layout, hasSpells);
            return {
                permanent: sections.permanent.map(({ key }) => key),
                tabs: sections.tabs.map(({ key }) => key),
            };
        };

        expect(keys(true)).toEqual({ permanent, tabs });

        expect(keys(false)).toEqual({ permanent, tabs: tabs.filter((key) => key !== 'spells') });
    });
});

describe('selectedSheetTab', () => {
    it.each([
        ['phone', true, 'play'],
        ['phone', false, 'play'],
        ['tablet', true, 'spells'],
        ['tablet', false, 'stats'],
        ['tabletLandscape', true, 'spells'],
        ['tabletLandscape', false, 'stats'],
        ['desktop', true, 'spells'],
        ['desktop', false, 'gear'],
    ] as const)('opens on %s with spells %s on %s', (layout, hasSpells, expected) => {
        expect(selectedSheetTab({ layout, hasSpells })).toBe(expected);
    });

    it('selects a requested tab that the layout has', () => {
        expect(selectedSheetTab({ layout: 'phone', hasSpells: true, requested: 'gear' })).toBe(
            'gear',
        );

        expect(selectedSheetTab({ layout: 'tablet', hasSpells: true, requested: 'stats' })).toBe(
            'stats',
        );

        expect(
            selectedSheetTab({ layout: 'desktop', hasSpells: true, requested: 'character' }),
        ).toBe('character');
    });

    it('uses the default for a requested section that is permanent or missing', () => {
        expect(selectedSheetTab({ layout: 'tablet', hasSpells: true, requested: 'play' })).toBe(
            'spells',
        );

        expect(selectedSheetTab({ layout: 'desktop', hasSpells: false, requested: 'stats' })).toBe(
            'gear',
        );

        expect(selectedSheetTab({ layout: 'tablet', hasSpells: false, requested: 'spells' })).toBe(
            'stats',
        );

        expect(selectedSheetTab({ layout: 'phone', hasSpells: false, requested: 'spells' })).toBe(
            'play',
        );
    });
});

describe('SheetTabs', () => {
    it('keeps tabs equal at the default text size', async () => {
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

        for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ width: 0 });

        expect(screen.getByText('Character')).toHaveStyle({ fontSize: 11.5, lineHeight: 13.2 });
    });

    it('sizes tabs to their words on windows narrower than 390, where "Character" would split', async () => {
        await setWindow({ width: 360 });
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

        for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ width: 'auto' });

        await setWindow({ width: 390 });

        for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ width: 0 });
    });

    it('sizes tabs to their words at larger text sizes, and stops labels growing at 1.4', async () => {
        await setFontScale(1.15);
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

        for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ width: 'auto' });

        await setFontScale(2);

        const label = screen.getByText('Character');

        expect(label).toHaveProp('allowFontScaling', false);

        expect(label).toHaveStyle({ fontSize: 11.5 * 1.4, lineHeight: 13.2 * 1.4 });
    });

    it('renders all five tabs with 16-point outline icons, selected styling, and web roving tabIndex', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const onSelect = jest.fn();
        await render(<SheetTabs activeTab="play" onSelect={onSelect} />);
        const tablist = screen.getByLabelText('Sheet sections');
        const tabs = screen.getAllByRole('tab');

        expect(tablist).toHaveProp('role', 'tablist');

        expect(tablist).toHaveStyle({
            backgroundColor: colors.structural,
            boxShadow: dropShadow(5, 'accent'),
        });

        expect(tabs).toHaveLength(5);

        for (const tabKey of ['play', 'stats', 'spells', 'gear', 'character'] as const) {
            const icon = screen.getByTestId(`tab-icon-${tabKey}`, { includeHiddenElements: true });

            expect(icon).toHaveProp('width', 16);

            expect(icon).toHaveProp('height', 16);

            expect(icon).toHaveProp('strokeWidth', 1.8);
        }

        expect(tabs[0]).toHaveProp('accessibilityState', { selected: true });

        expect(tabs[0]).toHaveProp('tabIndex', 0);

        expect(tabs[0]).toHaveStyle({ backgroundColor: colors.card });

        expect(screen.getByText('Play')).toHaveStyle({
            color: colors.structural,
            fontFamily: fonts.bold,
        });

        expect(screen.getByText('Character').props.numberOfLines).toBeUndefined();

        expect(tabs[1]).toHaveProp('accessibilityState', { selected: false });

        expect(tabs[1]).toHaveProp('tabIndex', -1);

        expect(tabs[1]).toHaveStyle({ backgroundColor: colors.chipOnPlate });

        await fireEvent.press(tabs[2]);

        expect(onSelect).toHaveBeenCalledWith('spells');

        await fireEvent(tabs[0], 'focus', { currentTarget: { matches: () => true } });

        expect(tabs[0]).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });
    });

    it.each(['android', 'ios'] as const)(
        'omits tabIndex on %s so unselected tabs stay activatable',
        async (os) => {
            jest.replaceProperty(Platform, 'OS', os);
            await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

            for (const tab of screen.getAllByRole('tab')) {
                expect(tab.props.tabIndex).toBeUndefined();
            }
        },
    );

    it('omits Spells without leaving an empty slot and widens the remaining four tabs', async () => {
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} includeSpells={false} />);
        const tablist = screen.getByLabelText('Sheet sections');
        const tabs = screen.getAllByRole('tab');

        expect(tablist.children).toHaveLength(4);

        expect(tabs).toHaveLength(4);

        for (const tab of tabs) {
            expect(tab).toHaveStyle({ flexGrow: 1 });
        }

        expect(screen.queryByRole('tab', { name: 'Spells' })).toBeNull();
    });

    it('moves selection and focus to the exact destination tab with Arrow, Home, and End keys on web', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const focusedTabIds = recordFocusedTabs();
        const selected: SheetTab[] = [];
        const { rerender } = await render(
            <SheetTabs
                activeTab="stats"
                includeSpells={false}
                onSelect={(tab) => selected.push(tab)}
            />,
        );

        const keyDown = async (tabName: string, key: string) => {
            const preventDefault = jest.fn();
            await fireEvent(screen.getByRole('tab', { name: tabName }), 'keyDown', {
                key,
                preventDefault,
            });
            return preventDefault;
        };

        // Without Spells, ArrowRight from Stats jumps straight to Gear and focuses Gear.
        expect(await keyDown('Stats', 'ArrowRight')).toHaveBeenCalled();

        expect(selected.at(-1)).toBe('gear');

        await rerender(
            <SheetTabs
                activeTab="play"
                includeSpells={false}
                onSelect={(tab) => selected.push(tab)}
            />,
        );
        await keyDown('Play', 'ArrowLeft');

        expect(selected.at(-1)).toBe('character');

        await keyDown('Play', 'End');

        expect(selected.at(-1)).toBe('character');

        await keyDown('Character', 'Home');

        expect(selected.at(-1)).toBe('play');

        expect(focusedTabIds).toEqual([
            'sheet-tab-gear',
            'sheet-tab-character',
            'sheet-tab-character',
            'sheet-tab-play',
        ]);
    });

    describe('as a strip', () => {
        const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.props.testID);

        it('heads Play on a tablet and also Stats on desktop, where Stats stops being a tab', async () => {
            const strip = (layout: 'tablet' | 'desktop') => (
                <SheetTabs activeTab="gear" onSelect={jest.fn()} layout={layout} />
            );
            const { rerender } = await render(strip('tablet'));

            expect(screen.getByRole('heading', { name: 'Play' })).toHaveProp('aria-level', 2);

            expect(screen.queryByRole('heading', { name: 'Stats' })).toBeNull();

            // Play isn't a tab here, so this icon can only be the heading's.
            expect(screen.getByTestId('tab-icon-play', { includeHiddenElements: true })).toHaveProp(
                'width',
                16,
            );

            expect(tabNames()).toEqual([
                'sheet-tab-stats',
                'sheet-tab-spells',
                'sheet-tab-gear',
                'sheet-tab-character',
            ]);

            const gear = screen.getByRole('tab', { name: 'Gear' });
            await rerender(strip('desktop'));

            expect(screen.getAllByRole('heading').map(({ props }) => props.children)).toEqual([
                'Play',
                'Stats',
            ]);

            expect(tabNames()).toEqual([
                'sheet-tab-spells',
                'sheet-tab-gear',
                'sheet-tab-character',
            ]);

            // Still the same button, so it can keep keyboard focus through a resize.
            expect(screen.getByRole('tab', { name: 'Gear' })).toBe(gear);
        });

        it.each([
            [
                'tablet',
                { paddingHorizontal: 28, columnGap: 40 },
                { minHeight: 44, paddingTop: 6, paddingBottom: 5, gap: 3 },
                11.5,
            ],
            [
                'tabletLandscape',
                { paddingHorizontal: 28, columnGap: 40 },
                { minHeight: 44, flexDirection: 'row', gap: 7 },
                12.5,
            ],
            [
                'desktop',
                { paddingHorizontal: 34, columnGap: 48 },
                { minHeight: 40, flexDirection: 'row', gap: 7 },
                12.5,
            ],
        ] as const)('lays the strip out for %s', async (layout, columns, tabStyle, fontSize) => {
            await render(<SheetTabs activeTab="gear" onSelect={jest.fn()} layout={layout} />);

            expect(screen.getByTestId('sheet-strip-columns')).toHaveStyle({
                maxWidth: 1440,
                alignSelf: 'center',
                ...columns,
            });

            const heading = screen.getByRole('heading', { name: 'Play' });

            expect(heading).toHaveStyle({ fontSize: 13, fontFamily: fonts.bold });

            const equalShare = { flexGrow: 1, flexShrink: 1, width: 0, minWidth: 0 };

            expect(heading.parent).toHaveStyle(equalShare);

            expect(screen.getByLabelText('Sheet sections')).toHaveStyle({ ...equalShare, gap: 5 });

            for (const tab of screen.getAllByRole('tab')) {
                expect(tab).toHaveStyle({ ...tabStyle, width: 0 });
            }

            expect(screen.getByText('Gear')).toHaveStyle({ fontSize });
        });

        // Each row is the tabs' column in a window of the width named. 83 and 91 are about the widest
        // Android draws the bold word at each label size, and `around` is the rest of the tab.
        it.each([
            ['720', 'tablet', true, 312, { word: 83, around: 4 }, 'wider'],
            ['720 without Spells', 'tablet', false, 312, { word: 83, around: 4 }, 'equal'],
            ['820 with a narrower word', 'tablet', true, 362, { word: 80, around: 4 }, 'equal'],
            ['1024', 'tabletLandscape', true, 464, { word: 91, around: 31 }, 'wider'],
            ['1180', 'tabletLandscape', true, 542, { word: 91, around: 31 }, 'equal'],
            ['1280 with a narrower word', 'desktop', true, 372, { word: 88, around: 31 }, 'equal'],
        ] as const)(
            'at double text size, makes "Character" as wide as its bold word needs: %s',
            async (_window, layout, includeSpells, width, { word, around }, expected) => {
                await setFontScale(2);
                await render(
                    <SheetTabs
                        activeTab="character"
                        onSelect={jest.fn()}
                        includeSpells={includeSpells}
                        layout={layout}
                    />,
                );
                const measured = screen.getByTestId('sheet-tab-measure', {
                    includeHiddenElements: true,
                });
                const label = screen.getByText('Character');

                expect(StyleSheet.flatten(measured.props.style)).toMatchObject(
                    StyleSheet.flatten(label.props.style),
                );

                await fireEvent(screen.getByLabelText('Sheet sections'), 'layout', {
                    nativeEvent: { layout: { x: 0, y: 0, width, height: 44 } },
                });
                await fireEvent(measured, 'layout', {
                    nativeEvent: { layout: { x: 0, y: 0, width: word, height: 18 } },
                });

                const grows = screen.getAllByRole('tab').map(({ props }) => {
                    const { width: basis, flexGrow } = StyleSheet.flatten(props.style);

                    expect(basis).toBe(0);

                    return flexGrow as number;
                });
                const others = grows.slice(0, -1);
                const grow = grows[grows.length - 1];

                expect(new Set(others)).toEqual(new Set([1]));

                if (expected === 'equal') expect(grow).toBe(1);
                else expect(grow).toBeGreaterThan(1);

                const share = ((width - 5 * others.length) * grow) / (others.length + grow);

                // A point to spare, because the tab's edges round to whole pixels.
                expect(share).toBeGreaterThanOrEqual(word + around + 1 - 0.001);
            },
        );

        it('makes the tabs equal again when enlarged text goes back to normal', async () => {
            await setFontScale(2);
            await render(<SheetTabs activeTab="character" onSelect={jest.fn()} layout="tablet" />);
            await fireEvent(screen.getByLabelText('Sheet sections'), 'layout', {
                nativeEvent: { layout: { x: 0, y: 0, width: 312, height: 44 } },
            });
            await fireEvent(
                screen.getByTestId('sheet-tab-measure', { includeHiddenElements: true }),
                'layout',
                { nativeEvent: { layout: { x: 0, y: 0, width: 83, height: 18 } } },
            );

            expect(screen.getByRole('tab', { name: 'Character' })).not.toHaveStyle({ flexGrow: 1 });

            await setFontScale(1);

            for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ flexGrow: 1 });
        });

        it.each(['android', 'web'] as const)(
            'resizes the same row and tabs as the layout changes, which keeps their focus: %s',
            async (os) => {
                jest.replaceProperty(Platform, 'OS', os);
                await setWindow({ width: 360 });
                await render(<SheetTabs activeTab="gear" onSelect={jest.fn()} />);
                const row = screen.getByLabelText('Sheet sections');
                const gear = screen.getByRole('tab', { name: 'Gear' });
                const expectSameViews = (tabWidth: number | 'auto', rowWidth?: number) => {
                    expect(screen.getByLabelText('Sheet sections')).toBe(row);

                    expect(screen.getByRole('tab', { name: 'Gear' })).toBe(gear);

                    expect(StyleSheet.flatten(row.props.style).width).toBe(rowWidth);

                    expect(gear).toHaveStyle({ width: tabWidth });

                    // Android reads a view's flexBasis only once, so it couldn't change with these.
                    for (const { props } of [row, gear])
                        expect(StyleSheet.flatten(props.style)).not.toHaveProperty('flexBasis');
                };

                expectSameViews('auto');

                await setWindow({ width: 400 });

                expectSameViews(0);

                await screen.rerender(
                    <SheetTabs activeTab="gear" onSelect={jest.fn()} layout="tablet" />,
                );

                expectSameViews(0, 0);

                await setWindow({ width: 360 });
                await screen.rerender(<SheetTabs activeTab="gear" onSelect={jest.fn()} />);

                expectSameViews('auto');
            },
        );

        it('makes the shorter desktop tabs answer across 44', async () => {
            await render(<SheetTabs activeTab="gear" onSelect={jest.fn()} layout="desktop" />);

            for (const tab of screen.getAllByRole('tab')) {
                expect(tab).toHaveProp('hitSlop', { top: 2, bottom: 2 });
            }
        });

        it('shows a ring on a heading that a keyboard user is on, and keeps it out of Tab order', async () => {
            jest.replaceProperty(Platform, 'OS', 'web');
            await render(<SheetTabs activeTab="gear" onSelect={jest.fn()} layout="tablet" />);
            const heading = screen.getByRole('heading', { name: 'Play' });

            expect(heading).toHaveProp('tabIndex', -1);

            await fireEvent(heading, 'focus', { currentTarget: { matches: () => true } });

            expect(heading).toHaveStyle(focusRings.plate);

            await fireEvent(heading, 'blur', {});

            expect(heading).not.toHaveStyle(focusRings.plate);
        });

        it('moves among the tabs alone with the keyboard, wrapping past the headings', async () => {
            jest.replaceProperty(Platform, 'OS', 'web');
            const focusedTabIds = recordFocusedTabs();
            const onSelect = jest.fn();
            await render(<SheetTabs activeTab="spells" onSelect={onSelect} layout="desktop" />);

            for (const [from, key, to] of [
                ['Spells', 'ArrowLeft', 'character'],
                ['Character', 'ArrowRight', 'spells'],
                ['Character', 'Home', 'spells'],
                ['Spells', 'End', 'character'],
            ]) {
                await fireEvent(screen.getByRole('tab', { name: from }), 'keyDown', {
                    key,
                    preventDefault: jest.fn(),
                });

                expect(onSelect).toHaveBeenLastCalledWith(to);
            }

            expect(focusedTabIds).toEqual([
                'sheet-tab-character',
                'sheet-tab-spells',
                'sheet-tab-spells',
                'sheet-tab-character',
            ]);

            expect(screen.getAllByRole('tab').map(({ props }) => props.tabIndex)).toEqual([
                0, -1, -1,
            ]);
        });
    });

    describe('when the tab or heading with keyboard focus goes', () => {
        let page: WebPage;

        beforeEach(() => {
            page = mockWebPage();
        });

        afterEach(() => page.restore());

        const tabs = (
            activeTab: SheetTab,
            layout: 'phone' | 'tablet' | 'desktop',
            includeSpells = true,
        ) => (
            <SheetTabs
                activeTab={activeTab}
                onSelect={jest.fn()}
                layout={layout}
                includeSpells={includeSpells}
            />
        );

        /** The focused section, and whether that's its tab or its heading. */
        const focused = () => [
            page.focusedAttribute('role'),
            page.focusedAttribute('data-sheet-section'),
        ];

        it.each([
            ['play', 'phone', 'tablet'],
            ['play', 'phone', 'desktop'],
            ['stats', 'phone', 'desktop'],
            ['stats', 'tablet', 'desktop'],
        ] as const)(
            "hands focus from %s's tab to its heading, from %s to %s, without scrolling",
            async (section, from, to) => {
                const { rerender } = await render(tabs(section, from));
                page.focusOn(`[role="tab"][data-sheet-section="${section}"]`);

                await rerender(tabs('gear', to));

                expect(focused()).toEqual(['heading', section]);

                expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
            },
        );

        it('hands focus on from Stats after Home moves it there on a tablet', async () => {
            const { rerender } = await render(tabs('character', 'tablet'));
            await fireEvent(screen.getByRole('tab', { name: 'Character' }), 'keyDown', {
                key: 'Home',
                preventDefault: jest.fn(),
            });

            expect(focused()).toEqual(['tab', 'stats']);

            await rerender(tabs('gear', 'desktop'));

            expect(focused()).toEqual(['heading', 'stats']);

            expect(page.focus).toHaveBeenLastCalledWith({ preventScroll: true });
        });

        it.each([
            ['play', 'tablet', 'phone'],
            ['play', 'desktop', 'phone'],
            ['stats', 'desktop', 'phone'],
            ['stats', 'desktop', 'tablet'],
        ] as const)(
            "hands focus from %s's heading to the selected tab, from %s to %s, without scrolling",
            async (section, from, to) => {
                const { rerender } = await render(tabs('gear', from));
                page.focusOn(`[role="heading"][data-sheet-section="${section}"]`);

                await rerender(tabs('gear', to));

                expect(focused()).toEqual(['tab', 'gear']);

                expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
            },
        );

        it.each([
            ['phone', 'play'],
            ['tablet', 'stats'],
            ['desktop', 'gear'],
        ] as const)(
            'hands focus from a Spells tab that is dropped on %s to the selected tab, without scrolling',
            async (layout, fallback) => {
                const { rerender } = await render(tabs('spells', layout));
                page.focusOn('[role="tab"][data-sheet-section="spells"]');

                await rerender(tabs(fallback, layout, false));

                expect(focused()).toEqual(['tab', fallback]);

                expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
            },
        );

        it('moves to the tab that Tab reaches when the section passed as selected is missing', async () => {
            const { rerender } = await render(tabs('spells', 'phone'));
            page.focusOn('[role="tab"][data-sheet-section="spells"]');

            await rerender(tabs('spells', 'phone', false));

            expect(focused()).toEqual(['tab', 'play']);
        });

        it('leaves focus alone on a tab that stays, and off the tabs', async () => {
            const { rerender } = await render(tabs('gear', 'phone'));
            page.focusOn('[role="tab"][data-sheet-section="gear"]');

            for (const layout of ['tablet', 'desktop', 'phone'] as const) {
                await rerender(tabs('gear', layout));

                expect(focused()).toEqual(['tab', 'gear']);
            }

            page.blur();
            await rerender(tabs('gear', 'desktop', false));

            expect(page.focus).not.toHaveBeenCalled();
        });
    });
});
