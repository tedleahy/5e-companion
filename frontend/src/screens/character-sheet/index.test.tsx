import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { AccessibilityInfo, Platform, ScrollView, Text, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import CharacterSheetRoute from '@/app/characters/[id]';
import CharactersRoute from '@/app/index';
import type { SheetTab } from '@/components/sheet-tabs';
import { SEARCH_DEBOUNCE_MS } from '@/hooks/use-character-list';
import { CharacterSheetScreen } from '@/screens/character-sheet';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { dropShadow } from '@/theme';

// After the screens, because it replaces Reanimated with a mock that has no useReducedMotion.
import { renderRouter } from 'expo-router/testing-library';

/** How the mocked API answers for a character: a status, or null to never answer. */
let sheetStatus: number | null;
/** Sheets the mocked API serves by character id. */
let sheetsById: Record<string, CharacterSheet>;
/** The path of every request sent, oldest first. */
let paths: string[];

const mockWindow = { width: 390 };
jest.mock('@/hooks/use-breakpoint', () => {
    const actual = jest.requireActual('@/hooks/use-breakpoint');
    return { ...actual, useBreakpoint: () => actual.breakpointForWidth(mockWindow.width) };
});

/** Moves the fake clock on, letting queries and navigation settle in between. */
async function advance(ms: number) {
    await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
    });
}

/** Opens the app's real routes at `path` and waits for the first response. */
async function open(path: string) {
    const client = createTestQueryClient();
    const app = await renderRouter(
        {
            _layout: () => (
                <QueryClientProvider client={client}>
                    <Stack screenOptions={{ headerShown: false }} />
                </QueryClientProvider>
            ),
            index: CharactersRoute,
            'characters/[id]': CharacterSheetRoute,
        },
        { initialUrl: path },
    );
    await advance(0);
    return { pathname: () => app.getPathname() };
}

/** Presses the first link called `name`. */
async function follow(name: string | RegExp) {
    await fireEvent.press(screen.getAllByRole('link', { name })[0]);
    await advance(1000);
}

beforeEach(() => {
    jest.useFakeTimers();
    mockWindow.width = 390;
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
    process.env.EXPO_PUBLIC_API_TOKEN = 'test-token';
    paths = [];
    sheetStatus = 200;
    const brenna = loadSheetFixture('brenna');
    const thorn = loadSheetFixture('thorn');
    sheetsById = { brenna, thorn };

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
        const { pathname } = new URL(String(input));
        paths.push(pathname);
        const isList = pathname === '/api/v1/characters';
        if (!isList && sheetStatus === null) return new Promise<Response>(() => {});

        const id = pathname.replace('/api/v1/characters/', '');
        const status = isList ? 200 : sheetStatus!;
        const body = isList ? { characters: [brenna], drafts: [] } : (sheetsById[id] ?? brenna);
        return {
            ok: status === 200,
            status,
            json: async () => body,
            text: async () => JSON.stringify({ error: { code: 'error', message: 'Failed' } }),
        } as Response;
    });
});

afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_TOKEN;
});

describe('opening a sheet from the list', () => {
    it.each([
        ['a card on a phone', 390, /^Brenna Duskhollow\./],
        ['a card on a tablet', 1180, /^Brenna Duskhollow\./],
        ['Open sheet on desktop', 1440, /^Open sheet for Brenna Duskhollow, Half-elf warlock/],
    ])('opens it from %s', async (_description, width, link) => {
        mockWindow.width = width;
        const { pathname } = await open('/');

        // On the web, the href is what makes the link open with Enter or in a new tab.
        expect(screen.getByRole('link', { name: link }).props.href).toBe('/characters/brenna');

        await follow(link);

        expect(pathname()).toBe('/characters/brenna');

        expect(paths.at(-1)).toBe('/api/v1/characters/brenna');

        expect(screen.getByRole('heading', { name: 'Brenna Duskhollow' })).toBeOnTheScreen();
    });

    it('goes back to the list as it was, search included', async () => {
        const { pathname } = await open('/');
        await fireEvent.changeText(screen.getByLabelText('Find a character'), 'brenna');
        await advance(SEARCH_DEBOUNCE_MS);
        await follow(/^Brenna Duskhollow\./);

        await follow('Back to characters');

        expect(pathname()).toBe('/');

        expect(screen.getByLabelText('Find a character')).toHaveDisplayValue('brenna');
    });

    it('goes back to the list when the sheet was opened from a link', async () => {
        const { pathname } = await open('/characters/brenna');

        await follow('Back to characters');

        expect(pathname()).toBe('/');

        expect(screen.getByRole('heading', { name: 'Characters' })).toBeOnTheScreen();

        // The list took the sheet's place, rather than going on top of it.
        expect(router.canGoBack()).toBe(false);
    });
});

describe('a sheet that has not arrived', () => {
    /** Whether the text `title` is inside something with the alert role. */
    function isAlert(title: string) {
        let element = screen.getByText(title).parent;
        while (element && element.props.role !== 'alert') element = element.parent;
        return element !== null;
    }

    /** Every heading on screen with its level, in order. */
    function headings() {
        return screen
            .getAllByRole('heading')
            .map((heading) => [heading.props.children, heading.props['aria-level']]);
    }

    let announce: jest.SpyInstance;

    beforeEach(() => {
        announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    });

    it.each([
        ['loading', null],
        ["couldn't load", 500],
        ['not found', 404],
        ['signed out', 401],
    ])('has Back on the plate and no tabs while %s', async (_state, status) => {
        sheetStatus = status;
        const { pathname } = await open('/characters/brenna');

        expect(screen.queryAllByRole('tab')).toEqual([]);

        await follow('Back to characters');

        expect(pathname()).toBe('/');
    });

    it('shows the loading status, with Back already there', async () => {
        sheetStatus = null;
        await open('/characters/brenna');

        expect(headings()).toEqual([['Character', 1]]);

        expect(screen.getByRole('link', { name: 'Back to characters' })).toBeOnTheScreen();

        expect(screen.getByTestId('spinner', { includeHiddenElements: true })).toBeOnTheScreen();

        expect(screen.getByRole('status')).toHaveTextContent('Loading character…');

        expect(announce).toHaveBeenCalledWith('Loading character…');
    });

    it('offers Try again on an error, and shows the spinner while it runs', async () => {
        sheetStatus = 500;
        await open('/characters/brenna');

        expect(headings()).toEqual([
            ['Character', 1],
            ["Couldn't load this character", 2],
        ]);

        expect(screen.getByText(/^Check your connection and try again\./)).toBeOnTheScreen();

        expect(isAlert("Couldn't load this character")).toBe(true);

        expect(announce).toHaveBeenCalledWith("Couldn't load this character");

        sheetStatus = null;
        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
        await advance(0);

        expect(screen.getByRole('status')).toHaveTextContent('Loading character…');

        expect(screen.queryByText("Couldn't load this character")).toBeNull();
    });

    it('keeps keyboard focus on the page when Try again goes, on the web', async () => {
        // React Native's Jest setup gives every View this one mock.
        const focus = jest.mocked(
            (View as unknown as { prototype: { focus: () => void } }).prototype.focus,
        );
        focus.mockClear();
        sheetStatus = 500;
        await open('/characters/brenna');
        jest.replaceProperty(Platform, 'OS', 'web');

        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

        expect(focus.mock.contexts).toEqual([
            expect.objectContaining({ props: expect.objectContaining({ tabIndex: -1 }) }),
        ]);
    });

    it('says when there is no such character, with a way back instead of Try again', async () => {
        sheetStatus = 404;
        const { pathname } = await open('/characters/999');

        expect(headings()).toEqual([
            ['Character', 1],
            ['Character not found', 2],
        ]);

        expect(
            screen.getByText(
                'The link may be wrong, or the character may have been deleted or belong to another account.',
            ),
        ).toBeOnTheScreen();

        expect(isAlert('Character not found')).toBe(true);

        expect(announce).toHaveBeenCalledWith('Character not found');

        expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();

        const links = screen.getAllByRole('link', { name: 'Back to characters' });
        expect(links).toHaveLength(2);

        await fireEvent.press(links[1]);
        await advance(1000);

        expect(pathname()).toBe('/');
    });

    it('shows the development notice on a 401', async () => {
        sheetStatus = 401;
        await open('/characters/brenna');

        expect(screen.getByRole('heading', { name: 'Not signed in' })).toBeOnTheScreen();
    });

    it('names a missing setting', async () => {
        delete process.env.EXPO_PUBLIC_API_URL;
        const { pathname } = await open('/characters/brenna');

        expect(headings()).toEqual([
            ['Character', 1],
            ['API settings missing', 2],
        ]);

        expect(screen.queryAllByRole('tab')).toEqual([]);

        expect(screen.getByText('EXPO_PUBLIC_API_URL')).toBeOnTheScreen();

        await follow('Back to characters');

        expect(pathname()).toBe('/');
    });

    it("says it couldn't load when the browser reports it is offline", async () => {
        jest.mocked(globalThis.fetch).mockRejectedValue(new TypeError('Failed to fetch'));
        onlineManager.setOnline(false);

        try {
            await open('/characters/brenna');

            expect(
                screen.getByRole('heading', { name: "Couldn't load this character" }),
            ).toBeOnTheScreen();
        } finally {
            onlineManager.setOnline(true);
        }
    });
});

it('keeps a loaded sheet on screen when refreshing it fails', async () => {
    await open('/');
    await follow(/^Brenna Duskhollow\./);
    await follow('Back to characters');
    sheetStatus = 500;

    await follow(/^Brenna Duskhollow\./);

    expect(paths.filter((path) => path.endsWith('/brenna'))).toHaveLength(2);

    expect(screen.getByRole('heading', { name: 'Brenna Duskhollow' })).toBeOnTheScreen();

    expect(screen.queryByText("Couldn't load this character")).toBeNull();
});

describe('loaded sheet shell', () => {
    /** Fires a scroll event on the sheet's ScrollView with layout and content heights. */
    async function scrollSheet(y: number, contentHeight = 1700, layoutHeight = 812) {
        await fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
            nativeEvent: {
                contentOffset: { x: 0, y },
                contentSize: { width: 390, height: contentHeight },
                layoutMeasurement: { width: 390, height: layoutHeight },
            },
        });
    }

    /** Renders CharacterSheetScreen directly inside a QueryClientProvider so props can be tested. */
    async function renderScreen(
        id: string,
        renderTab?: (tab: SheetTab, sheet: CharacterSheet) => React.ReactNode,
    ) {
        const utils = await renderWithQuery(<CharacterSheetScreen id={id} renderTab={renderTab} />);
        await advance(0);
        return {
            ...utils,
            rerenderWith: async (
                nextId: string,
                nextRenderTab?: (tab: SheetTab, sheet: CharacterSheet) => React.ReactNode,
            ) => {
                await utils.rerender(
                    <CharacterSheetScreen id={nextId} renderTab={nextRenderTab} />,
                );
                await advance(0);
            },
        };
    }

    it('renders the tall SheetPlate attached directly above SheetTabs with body spacing', async () => {
        await open('/characters/brenna');

        expect(screen.getByRole('heading', { name: 'Brenna Duskhollow' })).toHaveProp(
            'aria-level',
            1,
        );

        expect(screen.getByText('Half-elf warlock 6, the Fiend')).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: /31\/44 hit points/ })).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: '13 AC, armor class' })).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: 'Sheet menu' })).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: 'Rest' })).toBeOnTheScreen();

        expect(screen.getByTestId('sheet-plate-tall')).not.toHaveStyle({
            boxShadow: dropShadow(5, 'accent'),
        });

        const tablist = screen.getByLabelText('Sheet sections');
        expect(tablist).toHaveProp('role', 'tablist');

        expect(tablist).toHaveStyle({
            boxShadow: dropShadow(5, 'accent'),
        });

        expect(screen.getByTestId('sheet-header')).toHaveStyle({ zIndex: 1 });

        expect(screen.getByTestId('sheet-body')).toHaveStyle({
            paddingTop: 17,
            paddingHorizontal: 12,
            paddingBottom: 16,
            gap: 13,
        });
    });

    it('opens the tab named in the route query and lets the user switch afterward', async () => {
        await open('/characters/brenna?tab=spells');

        expect(screen.getByTestId('sheet-tab-spells')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Spells')).toHaveProp('role', 'tabpanel');

        await fireEvent.press(screen.getByTestId('sheet-tab-gear'));

        expect(screen.getByTestId('sheet-tab-gear')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Gear')).toHaveProp('role', 'tabpanel');
    });

    it('falls back to Play for an unknown tab query or Spells on a non-spellcaster', async () => {
        await open('/characters/brenna?tab=unknown');

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        await open('/characters/thorn?tab=spells');

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');
    });

    it('shows five tabs for spellcasters and characters with spells, and four without spells', async () => {
        const { rerenderWith } = await renderScreen('brenna');

        expect(screen.getAllByRole('tab').map((tab) => tab.props.testID)).toEqual([
            'sheet-tab-play',
            'sheet-tab-stats',
            'sheet-tab-spells',
            'sheet-tab-gear',
            'sheet-tab-character',
        ]);

        expect(screen.getByRole('button', { name: '15 Spell save' })).toBeOnTheScreen();

        await rerenderWith('thorn');

        expect(screen.getAllByRole('tab').map((tab) => tab.props.testID)).toEqual([
            'sheet-tab-play',
            'sheet-tab-stats',
            'sheet-tab-gear',
            'sheet-tab-character',
        ]);

        expect(screen.queryByTestId('sheet-tab-spells')).toBeNull();

        expect(screen.getByRole('button', { name: '+3 Proficiency' })).toBeOnTheScreen();

        const brenna = loadSheetFixture('brenna');
        sheetsById.itemCaster = {
            ...loadSheetFixture('thorn'),
            id: 'itemCaster',
            spells: [brenna.spells[0]],
        };
        await rerenderWith('itemCaster');

        expect(screen.getByTestId('sheet-tab-spells')).toBeOnTheScreen();

        sheetsById.castingOnly = {
            ...brenna,
            id: 'castingOnly',
            spells: [],
        };
        await rerenderWith('castingOnly');

        expect(screen.getByTestId('sheet-tab-spells')).toBeOnTheScreen();
    });

    it('switches tabs, updates the tabpanel, and falls back to Play when spells disappear', async () => {
        const renderTab = (tab: SheetTab, sheet: CharacterSheet) => (
            <Text>{`${sheet.name}: ${tab}`}</Text>
        );
        const { client, rerenderWith } = await renderScreen('brenna', renderTab);

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        expect(screen.getByText('Brenna Duskhollow: play')).toBeOnTheScreen();

        await fireEvent.press(screen.getByTestId('sheet-tab-spells'));

        expect(screen.getByTestId('sheet-tab-spells')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: false,
        });

        expect(screen.getByLabelText('Spells')).toHaveProp('role', 'tabpanel');

        expect(screen.getByText('Brenna Duskhollow: spells')).toBeOnTheScreen();

        // Reloading the same character without spells falls back from Spells to Play, and
        // restoring spells later does not jump back to Spells.
        const brennaWithSpells = sheetsById.brenna;
        sheetsById.brenna = { ...brennaWithSpells, spellcasting: [], spells: [] };
        await act(async () => {
            await client.invalidateQueries({ queryKey: characterSheetQueryKey('brenna') });
        });
        await advance(0);

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        expect(screen.getByText('Brenna Duskhollow: play')).toBeOnTheScreen();

        sheetsById.brenna = brennaWithSpells;
        await act(async () => {
            await client.invalidateQueries({ queryKey: characterSheetQueryKey('brenna') });
        });
        await advance(0);

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        // Switching to another tab, scrolling compact, and navigating to a different character
        // resets to Play, restores the tall plate, and scrolls back to the top. Returning to the
        // first character also starts on Play instead of reviving the previous selection.
        await fireEvent.press(screen.getByTestId('sheet-tab-gear'));

        expect(screen.getByLabelText('Gear')).toHaveProp('role', 'tabpanel');

        await scrollSheet(80);

        expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

        const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
        await rerenderWith('thorn', renderTab);

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });

        await rerenderWith('brenna', renderTab);

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');
    });

    it('opens on the Play tab filled from the sheet, and goes back to it', async () => {
        await open('/characters/brenna');
        const panel = () => screen.getByTestId('sheet-body');

        expect(within(panel()).getByRole('heading', { name: 'Resources' })).toBeOnTheScreen();

        expect(within(panel()).getByText('Pact magic')).toBeOnTheScreen();

        await fireEvent.press(screen.getByTestId('sheet-tab-stats'));
        await fireEvent.press(screen.getByTestId('sheet-tab-play'));

        expect(within(panel()).getByRole('heading', { name: 'Resources' })).toBeOnTheScreen();
    });

    it.each(['stats', 'spells', 'gear', 'character'])(
        "keeps Play's blocks out of the %s tab",
        async (tab) => {
            await open('/characters/brenna');
            await fireEvent.press(screen.getByTestId(`sheet-tab-${tab}`));

            expect(screen.getByTestId(`sheet-tab-${tab}`)).toHaveProp('accessibilityState', {
                selected: true,
            });

            for (const name of ['Resources', 'Attacks', 'Actions']) {
                expect(screen.queryByRole('heading', { name })).toBeNull();
            }
        },
    );

    it('keeps content out from behind the sticky header and the system navigation bar', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await renderScreen('brenna');

        // Header is pinned as the ScrollView's sticky first child, so header and body share the
        // exact same inner width even when a desktop scrollbar is present.
        expect(screen.getByTestId('sheet-scroll')).toHaveProp('stickyHeaderIndices', [0]);

        await fireEvent(screen.getByTestId('sheet-header'), 'layout', {
            nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 112 } },
        });

        // The browser scrolls a control that takes focus to below this, which leaves room for the
        // header's shadow and the control's focus outline.
        expect(screen.getByTestId('sheet-scroll')).toHaveStyle({
            scrollPaddingTop: 124,
        } as object);

        const { children } = screen.getByTestId('sheet-body').parent!;
        expect(children.at(-1)).toBe(screen.getByTestId('sheet-bottom-inset'));

        expect(screen.getByTestId('sheet-bottom-inset').props.edges).toMatchObject({
            bottom: 'additive',
        });
    });

    it('snaps to CompactSheetPlate past 56 points and restores SheetPlate at 16 or less', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await renderScreen('brenna');

        // Disables browser scroll anchoring so shrinking the sticky header doesn't pull scrollTop
        // back to 0 and bounce the tall plate open again.
        expect(screen.getByTestId('sheet-scroll')).toHaveStyle({
            overflowAnchor: 'none',
        } as object);

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        await scrollSheet(55);

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        await scrollSheet(56);

        expect(screen.queryByTestId('sheet-plate-tall')).toBeNull();

        expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

        expect(screen.getByRole('heading', { name: 'Brenna' })).toHaveProp('aria-level', 1);

        expect(screen.getByLabelText('Sheet sections')).toHaveProp('role', 'tablist');

        // Hysteresis keeps the compact plate between 16 and 56 points.
        await scrollSheet(30);

        expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

        await scrollSheet(16);

        expect(screen.queryByTestId('sheet-plate-compact')).toBeNull();

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        expect(screen.getByRole('heading', { name: 'Brenna Duskhollow' })).toBeOnTheScreen();
    });

    it('skips collapsing when the body would fit or clamp within the expand threshold under the compact plate', async () => {
        await renderScreen('brenna');

        // 950 - (812 + (246 - 54)) = -54 <= 16: fits completely when compact.
        await scrollSheet(60, 950, 812);

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        // 1014 - (812 + 192) = 10 <= 16: still overflows slightly, but would clamp below 16 and bounce.
        await scrollSheet(60, 1014, 812);

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        expect(screen.queryByTestId('sheet-plate-compact')).toBeNull();

        // 1021 - (812 + 192) = 17 > 16: enough compact scroll remains to stay collapsed.
        await scrollSheet(60, 1021, 812);

        expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();
    });

    it('keeps Android tabs outside the scroller so a scroll reset cannot leave stale touch bounds', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await renderScreen('thorn');

        const scroll = screen.getByTestId('sheet-scroll');
        expect(within(scroll).queryByTestId('sheet-header')).toBeNull();

        expect(screen.getByTestId('sheet-header').parent).toBe(scroll.parent);

        expect(within(scroll).getByTestId('sheet-body')).toBeOnTheScreen();
    });

    it('keeps the Android scroller still during a drag and reserves the measured header height inside it', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await renderScreen('thorn');
        const header = screen.getByTestId('sheet-header');
        const scroll = screen.getByTestId('sheet-scroll');
        expect(header).toHaveStyle({ position: 'absolute' });

        // Padding alone leaves an absolute header underneath the Android status bar.
        expect(header.parent).toHaveProp('mode', 'margin');

        for (const height of [304, 112]) {
            await fireEvent(header, 'layout', { nativeEvent: { layout: { height } } });
            expect(scroll.props.contentContainerStyle).toContainEqual({ paddingTop: height });
        }
    });

    it('expands when the measured compact header leaves at most 16 points to scroll', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await renderScreen('thorn');
        const scroll = screen.getByTestId('sheet-scroll');
        await fireEvent(scroll, 'layout', { nativeEvent: { layout: { height: 812 } } });
        await scrollSheet(60, 1021, 812);

        // The estimated 192-point shrink leaves 17 points. One more point would force expansion.
        await fireEvent(scroll, 'contentSizeChange', 390, 829);
        expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

        await fireEvent(scroll, 'contentSizeChange', 390, 828);
        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();
    });

    it('resets scroll and restores the tall plate on tab switch without losing tab focus', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
        await renderScreen('brenna');
        await scrollSheet(80);

        expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

        const tablistBefore = screen.getByLabelText('Sheet sections');
        const focus = jest.mocked(
            (View as unknown as { prototype: { focus: () => void } }).prototype.focus,
        );
        focus.mockClear();

        await fireEvent(screen.getByTestId('sheet-tab-play'), 'keyDown', {
            key: 'ArrowRight',
            preventDefault: jest.fn(),
        });

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        expect(screen.getByTestId('sheet-tab-stats')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });

        expect(screen.getByLabelText('Sheet sections')).toBe(tablistBefore);

        expect(focus.mock.contexts).toEqual([
            expect.objectContaining({
                props: expect.objectContaining({ testID: 'sheet-tab-stats' }),
            }),
        ]);
    });

    it('renders sheet warnings in order above the tabpanel with code-based action buttons', async () => {
        sheetsById.warned = {
            ...loadSheetFixture('thorn'),
            id: 'warned',
            warnings: [
                {
                    code: 'resource_over_maximum',
                    lead: 'Channel divinity is above its maximum.',
                    detail: 'Set it to the maximum of 2.',
                    target_id: 'res-1',
                },
                {
                    code: 'unresolved_reference',
                    lead: 'Hunger of Hadar is no longer in your sources.',
                    detail: 'The saved spell stays on the sheet.',
                    target_id: 'spell-1',
                },
            ],
        };
        await renderScreen('warned', (tab) => <Text>{`tab-${tab}`}</Text>);

        const strips = screen.getAllByTestId('warning-strip');
        expect(strips).toHaveLength(2);

        expect(strips[0]).toHaveTextContent(
            /Channel divinity is above its maximum\..*Set it to the maximum of 2\./,
        );

        expect(strips[0]).toHaveTextContent(/Fix/);

        expect(strips[1]).toHaveTextContent(
            /Hunger of Hadar is no longer in your sources\..*The saved spell stays on the sheet\./,
        );

        expect(strips[1]).toHaveTextContent(/Open/);

        // Warning strips sit before the tabpanel inside the scrollable body.
        const bodyChildren = screen.getByTestId('sheet-body').children;
        const firstStripIndex = bodyChildren.findIndex(
            (child) => typeof child !== 'string' && child.props.testID === 'warning-strip',
        );
        const panelIndex = bodyChildren.findIndex(
            (child) => typeof child !== 'string' && child.props.role === 'tabpanel',
        );
        expect(firstStripIndex).toBeGreaterThanOrEqual(0);

        expect(panelIndex).toBeGreaterThan(firstStripIndex);
    });

    it('centers loaded sheets and missing states in a 390-point column on wide screens without remounting', async () => {
        const { rerenderWith } = await renderScreen('brenna');

        expect(screen.getByTestId('sheet-header')).not.toHaveStyle({ maxWidth: 390 });

        expect(screen.getByTestId('sheet-body')).not.toHaveStyle({ maxWidth: 390 });

        await fireEvent.press(screen.getByTestId('sheet-tab-gear'));
        const tablistBefore = screen.getByLabelText('Sheet sections');

        for (const width of [820, 1180, 1440]) {
            mockWindow.width = width;
            await rerenderWith('brenna');

            expect(screen.getByTestId('sheet-header')).toHaveStyle({
                maxWidth: 390,
                alignSelf: 'center',
            });

            expect(screen.getByTestId('sheet-body')).toHaveStyle({
                maxWidth: 390,
                alignSelf: 'center',
            });

            expect(screen.getByTestId('sheet-scroll')).not.toHaveStyle({ maxWidth: 390 });
        }

        // Active tab and tablist instance survived crossing the breakpoint.
        expect(screen.getByTestId('sheet-tab-gear')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Sheet sections')).toBe(tablistBefore);

        sheetStatus = 404;
        await open('/characters/999');

        expect(screen.getByTestId('sheet-header')).toHaveStyle({
            maxWidth: 390,
            alignSelf: 'center',
        });

        expect(screen.getByTestId('sheet-body')).toHaveStyle({
            maxWidth: 390,
            alignSelf: 'center',
        });
    });

    it('restores web keyboard focus inside the sheet when the plate snaps or Spells disappears', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const listeners = new Map<string, Map<string, (event: unknown) => void>>();
        const focusBySelector = new Map<string, jest.Mock>();
        const viewProto = View.prototype as unknown as Record<string, unknown>;
        const originalAdd = viewProto.addEventListener;
        const originalRemove = viewProto.removeEventListener;
        const originalQuery = viewProto.querySelector;
        const originalContains = viewProto.contains;
        const originalDocument = (globalThis as Record<string, unknown>).document;
        const body = {};

        viewProto.addEventListener = function (
            this: { props?: { testID?: string } },
            type: string,
            listener: (event: unknown) => void,
        ) {
            const id = this.props?.testID ?? 'unknown';
            const map = listeners.get(id) ?? new Map();
            map.set(type, listener);
            listeners.set(id, map);
        };
        viewProto.removeEventListener = function (
            this: { props?: { testID?: string } },
            type: string,
        ) {
            listeners.get(this.props?.testID ?? 'unknown')?.delete(type);
        };
        viewProto.querySelector = function (selector: string) {
            const focus = focusBySelector.get(selector);
            return focus ? { focus } : null;
        };
        const fakeDocument: { body: object; activeElement: unknown } = {
            body,
            activeElement: body,
        };
        viewProto.contains = function (this: { props?: { testID?: string } }, node: unknown) {
            return this.props?.testID === 'sheet-plate-slot' && node !== body;
        };
        (globalThis as Record<string, unknown>).document = fakeDocument;

        const bodyFocus = jest.mocked(
            (View as unknown as { prototype: { focus: () => void } }).prototype.focus,
        );
        bodyFocus.mockClear();

        try {
            const { client } = await renderScreen('brenna');
            const hpSelector =
                '[aria-label*="hit point"], [role="button"][aria-haspopup="dialog"]:not([aria-label])';

            // 1. Focusing Back before snapping to compact restores focus onto compact Back without scrolling.
            const backFocus = jest.fn();
            focusBySelector.set('[aria-label="Back to characters"]', backFocus);
            fakeDocument.activeElement = {
                getAttribute: (name: string) =>
                    name === 'aria-label' ? 'Back to characters' : null,
            };

            await scrollSheet(80);

            expect(backFocus).toHaveBeenCalledWith({ preventScroll: true });

            // 2. Focusing compact HP (with aria-label) and expanding to tall restores focus onto
            // tall VitalsCutout without scrolling; snapping back from tall VitalsCutout (no
            // aria-label, text-derived name) restores focus onto compact HP without scrolling.
            const hpFocus = jest.fn();
            focusBySelector.clear();
            focusBySelector.set(hpSelector, hpFocus);
            fakeDocument.activeElement = {
                getAttribute: (name: string) =>
                    name === 'aria-label'
                        ? '31/44 +5 temp hit points. Open the hit point pad'
                        : null,
            };

            await scrollSheet(10);

            expect(hpFocus).toHaveBeenCalledWith({ preventScroll: true });

            hpFocus.mockClear();
            fakeDocument.activeElement = {
                getAttribute: (name: string) => (name === 'aria-haspopup' ? 'dialog' : null),
                textContent: '31/44 hit points, 5 temporary. Tap to heal or damage.',
            };

            await scrollSheet(80);

            expect(hpFocus).toHaveBeenCalledWith({ preventScroll: true });

            // 3. Focusing a tall-only control (Rest) falls back to sheet-body with preventScroll.
            fakeDocument.activeElement = body;
            await scrollSheet(10);
            focusBySelector.clear();
            bodyFocus.mockClear();
            fakeDocument.activeElement = { getAttribute: () => null, textContent: 'Rest' };

            await scrollSheet(80);

            expect(bodyFocus.mock.contexts).toEqual([
                expect.objectContaining({
                    props: expect.objectContaining({ testID: 'sheet-body' }),
                }),
            ]);

            expect(bodyFocus).toHaveBeenCalledWith({ preventScroll: true });

            // 4. Focusing Spells tab when spells disappear moves focus to Play even when Chromium
            // fires focusout with relatedTarget=null while the disappearing tab is still connected.
            fakeDocument.activeElement = body;
            const playFocus = jest.fn();
            focusBySelector.set('[data-testid="sheet-tab-play"]', playFocus);
            await fireEvent.press(screen.getByTestId('sheet-tab-spells'));
            const spellsTabNode = {
                isConnected: true,
                closest: () => ({
                    getAttribute: (name: string) =>
                        name === 'data-testid' ? 'sheet-tab-spells' : null,
                }),
            };
            listeners.get('sheet-tabs-slot')?.get('focusin')?.({ target: spellsTabNode });

            // Simulate Chromium firing focusout just before detaching the removed Spells tab.
            listeners.get('sheet-tabs-slot')?.get('focusout')?.({
                target: spellsTabNode,
                relatedTarget: null,
            });
            spellsTabNode.isConnected = false;

            const brennaWithSpells = sheetsById.brenna;
            sheetsById.brenna = { ...brennaWithSpells, spellcasting: [], spells: [] };
            await act(async () => {
                await client.invalidateQueries({ queryKey: characterSheetQueryKey('brenna') });
            });
            await advance(0);

            expect(playFocus).toHaveBeenCalledWith({ preventScroll: true });

            // 5. Restoring spells and refreshing again while an unrelated control (Back) holds
            // focus leaves Play untouched and does not steal focus from Back.
            playFocus.mockClear();
            sheetsById.brenna = brennaWithSpells;
            await act(async () => {
                await client.invalidateQueries({ queryKey: characterSheetQueryKey('brenna') });
            });
            await advance(0);

            await fireEvent.press(screen.getByTestId('sheet-tab-spells'));
            const spellsAgain = {
                isConnected: true,
                closest: () => ({
                    getAttribute: (name: string) =>
                        name === 'data-testid' ? 'sheet-tab-spells' : null,
                }),
            };
            const unrelatedBack = {
                getAttribute: (name: string) =>
                    name === 'aria-label' ? 'Back to characters' : null,
            };
            listeners.get('sheet-tabs-slot')?.get('focusin')?.({ target: spellsAgain });
            listeners.get('sheet-tabs-slot')?.get('focusout')?.({
                target: spellsAgain,
                relatedTarget: unrelatedBack,
            });
            fakeDocument.activeElement = unrelatedBack;

            sheetsById.brenna = { ...brennaWithSpells, spellcasting: [], spells: [] };
            await act(async () => {
                await client.invalidateQueries({ queryKey: characterSheetQueryKey('brenna') });
            });
            await advance(0);

            expect(playFocus).not.toHaveBeenCalled();
        } finally {
            viewProto.addEventListener = originalAdd;
            viewProto.removeEventListener = originalRemove;
            viewProto.querySelector = originalQuery;
            viewProto.contains = originalContains;
            (globalThis as Record<string, unknown>).document = originalDocument;
        }
    });

    it('lets controls inside the scroll view handle taps while the soft keyboard is open', async () => {
        await open('/characters/brenna?tab=spells');

        expect(screen.getByTestId('sheet-scroll')).toHaveProp(
            'keyboardShouldPersistTaps',
            'handled',
        );
    });
});
