import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import {
    AccessibilityInfo,
    DeviceEventEmitter,
    Dimensions,
    Platform,
    ScrollView,
} from 'react-native';

import type { SheetWarning } from '@/api/character-sheet';
import CharacterSheetRoute from '@/app/characters/[id]';
import CharactersRoute from '@/app/index';
import type { SheetTab } from '@/components/sheet-tabs';
import { SEARCH_DEBOUNCE_MS } from '@/hooks/use-character-list';
import { CharacterSheetScreen } from '@/screens/character-sheet';
import { activeCondition } from '@/test-utils/active-condition';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import {
    refreshSheet,
    settle,
    startSheetApi,
    stopSheetApi,
    type SheetApi,
} from '@/test-utils/sheet-api';
import { loadSheetFixture, withoutSpells } from '@/test-utils/sheet-fixtures';
import { headings } from '@/test-utils/sheet-queries';
import { SIDE_INSETS, spaceBeside, withSideInsets } from '@/test-utils/side-insets';
import { mockWebPage, type WebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';
import { dropShadow, typography } from '@/theme';

// After the screens, because it replaces Reanimated with a mock that has no useReducedMotion.
import { renderRouter } from 'expo-router/testing-library';

let api: SheetApi;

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
    await settle();
    return { pathname: () => app.getPathname() };
}

/** Presses the first link called `name`. */
async function follow(name: string | RegExp) {
    await fireEvent.press(screen.getAllByRole('link', { name })[0]);
    await settle(1000);
}

beforeEach(async () => {
    api = startSheetApi();
    await setWindow({ width: 390, height: 844, fontScale: 1 });
});

afterEach(stopSheetApi);

describe('opening a sheet from the list', () => {
    it.each([
        ['a card on a phone', 390, /^Brenna Duskhollow\./],
        ['a card on a tablet', 1180, /^Brenna Duskhollow\./],
        ['Open sheet on desktop', 1440, /^Open sheet for Brenna Duskhollow, Half-elf warlock/],
    ])('opens it from %s', async (_description, width, link) => {
        await setWindow({ width });
        const { pathname } = await open('/');

        // On the web, the href is what makes the link open with Enter or in a new tab.
        expect(screen.getByRole('link', { name: link }).props.href).toBe('/characters/brenna');

        await follow(link);

        expect(pathname()).toBe('/characters/brenna');

        expect(api.paths.at(-1)).toBe('/api/v1/characters/brenna');

        expect(screen.getByRole('heading', { name: 'Brenna Duskhollow' })).toBeOnTheScreen();
    });

    it('goes back to the list as it was, search included', async () => {
        const { pathname } = await open('/');
        await fireEvent.changeText(screen.getByLabelText('Find a character'), 'brenna');
        await settle(SEARCH_DEBOUNCE_MS);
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

describe('leaving a sheet in the middle of a note', () => {
    it('saves on the way out, and has the draft and its failure on the way back', async () => {
        await open('/characters/brenna?tab=character');
        const field = () => screen.getByLabelText('Notes about Brenna');
        await fireEvent.changeText(field(), 'The bell rang');
        api.paths.length = 0;

        await fireEvent.press(screen.getByRole('link', { name: 'Back to characters' }));
        // Sooner than the pause in typing would have saved it.
        await settle(100);

        expect(api.paths).toContain('/api/v1/characters/brenna/notes');

        await settle(1000);
        await follow(/^Brenna Duskhollow\./);
        await fireEvent.press(screen.getByRole('tab', { name: 'Character' }));

        expect(field()).toHaveDisplayValue('The bell rang');

        expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    });
});

describe('another note arriving above the draft', () => {
    /** Types in Brenna's notes from 300 points down, after the tablet saved another note. */
    async function clash() {
        await open('/characters/brenna?tab=character');
        const { width } = Dimensions.get('window');
        const scroller = width < 720 ? 'sheet-scroll' : 'sheet-column-character';
        await fireEvent.scroll(screen.getByTestId(scroller), {
            nativeEvent: {
                contentOffset: { x: 0, y: 300 },
                contentSize: { width, height: 2000 },
                layoutMeasurement: { width, height: 600 },
            },
        });
        const field = screen.getByLabelText('Notes about Brenna');
        await fireEvent(field, 'focus');
        await fireEvent.changeText(field, 'Mine');
        const { brenna } = api.sheets;
        api.sheets.brenna = { ...brenna, notes: 'Theirs', lock_version: brenna.lock_version + 1 };
        api.saveStatus = 409;
        await settle(900);
        return { field, scroller };
    }

    /** Reports the height of the warning and the newer note. */
    async function layOutNewer(height: number, width = 300) {
        await fireEvent(screen.getByTestId('note-above'), 'layout', {
            nativeEvent: { layout: { x: 0, y: 0, width, height } },
        });
    }

    let scrollTo: jest.SpyInstance;

    beforeEach(() => {
        scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    });

    it.each([390, 820])('keeps the line being typed where it was at %d wide', async (width) => {
        await setWindow({ width });
        const { scroller } = await clash();
        scrollTo.mockClear();

        await layOutNewer(160);

        expect(scrollTo.mock.calls).toEqual([[{ y: 460, animated: false }]]);

        expect(scrollTo.mock.contexts[0].props.testID).toBe(scroller);
    });

    it('leaves the page alone when the player is not typing, or the window changed', async () => {
        const { field } = await clash();
        await layOutNewer(160);
        scrollTo.mockClear();

        await layOutNewer(220, 200);
        await fireEvent(field, 'blur');
        await layOutNewer(260, 200);

        expect(scrollTo).not.toHaveBeenCalled();
    });
});

describe('a sheet that has not arrived', () => {
    /** Whether the text `title` is inside something with the alert role. */
    function isAlert(title: string) {
        let element = screen.getByText(title).parent;
        while (element && element.props.role !== 'alert') element = element.parent;
        return element !== null;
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
        api.sheetStatus = status;
        const { pathname } = await open('/characters/brenna');

        expect(screen.queryAllByRole('tab')).toEqual([]);

        await follow('Back to characters');

        expect(pathname()).toBe('/');
    });

    it('shows the loading status, with Back already there', async () => {
        api.sheetStatus = null;
        await open('/characters/brenna');

        expect(headings()).toEqual([['Character', 1]]);

        expect(screen.getByRole('link', { name: 'Back to characters' })).toBeOnTheScreen();

        expect(screen.getByTestId('spinner', { includeHiddenElements: true })).toBeOnTheScreen();

        expect(screen.getByRole('status')).toHaveTextContent('Loading character…');

        expect(announce).toHaveBeenCalledWith('Loading character…');
    });

    it.each([
        ['phone', 719, typography.nameDesktop, typography.status],
        ['wide', 720, typography.titleDesktop, typography.statusDesktop],
    ])('uses the %s plate and message sizes at %i points', async (_size, width, title, status) => {
        await setWindow({ width });
        api.sheetStatus = null;
        await open('/characters/brenna');

        expect(screen.getByRole('heading', { name: 'Character' })).toHaveStyle(title);

        expect(screen.getByRole('status')).toHaveStyle(status);
    });

    it('gives a wide message the width of the plate above it', async () => {
        await setWindow({ width: 1440 });
        api.sheetStatus = 500;
        await open('/characters/brenna');

        expect(screen.getByTestId('sheet-body')).toHaveStyle({
            maxWidth: 1440,
            paddingHorizontal: 34,
        });
    });

    it.each([
        ['link', 'Back to characters'],
        ['button', 'Try again'],
    ])(
        'keeps keyboard focus on the %s %s as the window crosses 720 points, on the web',
        async (role, name) => {
            jest.replaceProperty(Platform, 'OS', 'web');
            await setWindow({ width: 719 });
            api.sheetStatus = 500;
            await renderWithQuery(<CharacterSheetScreen id="brenna" />);
            await settle();
            await fireEvent(screen.getByRole(role, { name }), 'focus', {
                currentTarget: { matches: () => true },
            });

            await setWindow({ width: 720 });

            expect(screen.getByRole(role, { name })).toHaveStyle({ outlineWidth: 2 });
        },
    );

    it('offers Try again on an error, and shows the spinner while it runs', async () => {
        api.sheetStatus = 500;
        await open('/characters/brenna');

        expect(headings()).toEqual([
            ['Character', 1],
            ["Couldn't load this character", 2],
        ]);

        expect(screen.getByText(/^Check your connection and try again\./)).toBeOnTheScreen();

        expect(isAlert("Couldn't load this character")).toBe(true);

        expect(announce).toHaveBeenCalledWith("Couldn't load this character");

        api.sheetStatus = null;
        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
        await settle();

        expect(screen.getByRole('status')).toHaveTextContent('Loading character…');

        expect(screen.queryByText("Couldn't load this character")).toBeNull();
    });

    it('keeps keyboard focus on the page when Try again goes, on the web', async () => {
        const page = mockWebPage();
        try {
            api.sheetStatus = 500;
            await renderWithQuery(<CharacterSheetScreen id="brenna" />);
            await settle();

            await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

            expect(page.focusedAttribute('data-testid')).toBe('sheet-body');

            expect(page.focusedAttribute('tabIndex')).toBe('-1');
        } finally {
            page.restore();
        }
    });

    describe('with keyboard focus on Back as the sheet arrives, on the web', () => {
        let page: WebPage;

        beforeEach(() => {
            page = mockWebPage();
        });

        afterEach(() => page.restore());

        /** Answers the request that's waiting, and checks that the new plate's Back has focus. */
        async function expectBackToKeepFocus(answer: () => void, plate: string) {
            page.focusOn('[data-plate-control="back"]');
            page.focus.mockClear();

            answer();
            await settle();

            expect(screen.getByTestId(plate)).toBeOnTheScreen();

            expect(page.focusedAttribute('data-plate-control')).toBe('back');

            expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        }

        it.each([
            [390, 'sheet-plate-tall'],
            [820, 'sheet-plate-wide'],
        ])('keeps it on a first load, at %i points', async (width, plate) => {
            await setWindow({ width });
            const answer = api.holdSheet();
            await renderWithQuery(<CharacterSheetScreen id="brenna" />);
            await settle();

            await expectBackToKeepFocus(answer, plate);
        });

        it.each([
            [390, 'sheet-plate-tall'],
            [820, 'sheet-plate-wide'],
        ])('keeps it when Try again works, at %i points', async (width, plate) => {
            await setWindow({ width });
            api.sheetStatus = 500;
            await renderWithQuery(<CharacterSheetScreen id="brenna" />);
            await settle();
            const answer = api.holdSheet();
            await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
            await settle();

            expect(screen.getByRole('status')).toHaveTextContent('Loading character…');

            await expectBackToKeepFocus(answer, plate);
        });
    });

    it('says when there is no such character, with a way back instead of Try again', async () => {
        api.sheetStatus = 404;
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
        await settle(1000);

        expect(pathname()).toBe('/');
    });

    it('shows the development notice on a 401', async () => {
        api.sheetStatus = 401;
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

describe('beside a camera cutout or a navigation bar at the side of the screen', () => {
    /** Everything that has to stay clear of the sides, by name. Some layouts lack some of it. */
    const contents = () => ({
        back: screen.getByRole('link', { name: 'Back to characters' }),
        hitPoints: screen.queryAllByRole('button', { name: /hit points/ }).at(0),
        firstTab: screen.queryAllByRole('tab').at(0),
        lastTab: screen.queryAllByRole('tab').at(-1),
        firstBlock: screen.queryAllByTestId('block').at(0),
        lastBlock: screen.queryAllByTestId('block').at(-1),
        tryAgain: screen.queryByRole('button', { name: 'Try again' }),
    });

    /** The space beside each of `contents`. */
    const spaces = () =>
        Object.entries(contents()).flatMap(([name, element]) =>
            element ? [{ name, ...spaceBeside(element) }] : [],
        );

    async function renderSheet(insets: boolean) {
        const sheet = <CharacterSheetScreen id="brenna" />;
        await renderWithQuery(insets ? withSideInsets(sheet) : sheet);
        await settle();
    }

    it.each([
        ['tall phone', 640, 200, 0, 'sheet-plate-tall'],
        ['compact phone', 640, 200, 80, 'sheet-plate-compact'],
        ['tablet', 820, 200, 0, 'sheet-plate-wide'],
        ['desktop', 1440, 200, 0, 'sheet-plate-wide'],
        ['failed phone', 640, 500, 0, 'sheet-plate-slot'],
        ['failed desktop', 1440, 500, 0, 'sheet-plate-slot'],
    ])(
        'paints a %s plate to the edges, and keeps what is on the sheet clear of them',
        async (_name, width, status, scrollY, plate) => {
            await setWindow({ width });
            api.sheetStatus = status;
            const show = async (insets: boolean) => {
                await renderSheet(insets);
                if (scrollY > 0) {
                    await fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
                        nativeEvent: { contentOffset: { x: 0, y: scrollY } },
                    });
                }
            };
            await show(false);
            const before = spaces();
            await screen.unmount();

            await show(true);

            expect(spaces()).toEqual(
                before.map(({ name, left, right }) => ({
                    name,
                    left: left + SIDE_INSETS.left,
                    right: right + SIDE_INSETS.right,
                })),
            );

            const bands = [screen.getByTestId(plate)];
            if (status === 200) {
                bands.push(
                    width < 720
                        ? screen.getByLabelText('Sheet sections')
                        : screen.getByTestId('sheet-strip'),
                );
            }
            for (const band of bands) expect(spaceBeside(band)).toEqual({ left: 0, right: 0 });
        },
    );
});

it('keeps a loaded sheet on screen when refreshing it fails', async () => {
    await open('/');
    await follow(/^Brenna Duskhollow\./);
    await follow('Back to characters');
    api.sheetStatus = 500;

    await follow(/^Brenna Duskhollow\./);

    expect(api.paths.filter((path) => path.endsWith('/brenna'))).toHaveLength(2);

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
    async function renderScreen(id: string) {
        const utils = await renderWithQuery(<CharacterSheetScreen id={id} />);
        await settle();
        return {
            ...utils,
            rerenderWith: async (nextId: string, initialTab?: SheetTab) => {
                await utils.rerender(<CharacterSheetScreen id={nextId} initialTab={initialTab} />);
                await settle();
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

        const panel = screen.getByLabelText('Spells');
        expect(panel).toHaveProp('role', 'tabpanel');

        expect(panel.props.id).toBeTruthy();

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
        api.sheets.itemCaster = {
            ...loadSheetFixture('thorn'),
            id: 'itemCaster',
            spells: [brenna.spells[0]],
        };
        await rerenderWith('itemCaster');

        expect(screen.getByTestId('sheet-tab-spells')).toBeOnTheScreen();

        api.sheets.castingOnly = {
            ...brenna,
            id: 'castingOnly',
            spells: [],
        };
        await rerenderWith('castingOnly');

        expect(screen.getByTestId('sheet-tab-spells')).toBeOnTheScreen();
    });

    it('switches tabs, updates the tabpanel, and falls back to Play when spells disappear', async () => {
        const { client, rerenderWith } = await renderScreen('brenna');
        const panel = (name: string) => within(screen.getByLabelText(name));

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        expect(panel('Play').getByRole('heading', { name: 'Resources' })).toBeOnTheScreen();

        await fireEvent.press(screen.getByTestId('sheet-tab-spells'));

        expect(screen.getByTestId('sheet-tab-spells')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: false,
        });

        expect(panel('Spells').getByText('Eldritch blast')).toBeOnTheScreen();

        // Reloading the same character without spells falls back from Spells to Play, and
        // restoring spells later does not jump back to Spells.
        await refreshSheet(api, client, withoutSpells(loadSheetFixture('brenna')));

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(panel('Play').getByRole('heading', { name: 'Resources' })).toBeOnTheScreen();

        await refreshSheet(api, client, loadSheetFixture('brenna'));

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        // Switching to another tab, scrolling compact, and navigating to a different character
        // resets to Play, restores the tall plate, and starts a new scroller at the top. Returning
        // to the first character also starts on Play instead of reviving the previous selection.
        await fireEvent.press(screen.getByTestId('sheet-tab-gear'));

        expect(panel('Gear').getByText('Prayer book')).toBeOnTheScreen();

        await scrollSheet(80);

        expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

        const scrollBefore = screen.getByTestId('sheet-scroll');
        await rerenderWith('thorn');

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        expect(screen.getByTestId('sheet-scroll')).not.toBe(scrollBefore);

        await rerenderWith('brenna');

        expect(screen.getByTestId('sheet-tab-play')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByLabelText('Play')).toHaveProp('role', 'tabpanel');

        // A new tab link for the same character also starts afresh on the tab it names.
        await scrollSheet(80);

        const scrollOnPlay = screen.getByTestId('sheet-scroll');
        await rerenderWith('brenna', 'gear');

        expect(screen.getByTestId('sheet-tab-gear')).toHaveProp('accessibilityState', {
            selected: true,
        });

        expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();

        expect(screen.getByTestId('sheet-scroll')).not.toBe(scrollOnPlay);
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

        const { children } = screen.getByTestId('sheet-body').parent!.parent!;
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
        expect(header.parent?.parent).toHaveProp('mode', 'margin');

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

    it('renders sheet warnings in order above the tabpanel with code-based action buttons', async () => {
        api.sheets.warned = {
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
        await renderScreen('warned');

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

    describe('keyboard focus on the web', () => {
        let page: WebPage;

        beforeEach(() => {
            page = mockWebPage();
        });

        afterEach(() => page.restore());

        const focusedTestId = () => page.focusedAttribute('data-testid');

        const focusedPlateControl = () => page.focusedAttribute('data-plate-control');

        /** Goes from the Stats tab to Spells with the keyboard, which must take focus along. */
        async function moveToSpells() {
            await fireEvent(screen.getByTestId('sheet-tab-stats'), 'keyDown', {
                key: 'ArrowRight',
                preventDefault: jest.fn(),
            });

            expect(focusedTestId()).toBe('sheet-tab-spells');
        }

        it('resets scroll and restores the tall plate on tab switch without losing tab focus', async () => {
            const scrollTo = jest
                .spyOn(ScrollView.prototype, 'scrollTo')
                .mockImplementation(() => {});
            await renderScreen('brenna');
            await scrollSheet(80);

            expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

            const tablistBefore = screen.getByLabelText('Sheet sections');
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

            expect(focusedTestId()).toBe('sheet-tab-stats');

            expect(page.focus).toHaveBeenCalledTimes(1);
        });

        it('moves focus to the twin control without scrolling when the plates swap', async () => {
            await renderScreen('brenna');
            page.focusOn('[data-plate-control="hit-points"]');

            await scrollSheet(80);

            expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

            expect(focusedPlateControl()).toBe('hit-points');

            expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        });

        it('moves focus to the twin when only the height changes, which the plate handles itself', async () => {
            await setWindow({ width: 820 });
            await renderScreen('brenna');
            page.focusOn('[data-plate-control="concentration"]');

            await setWindow({ height: 400 });

            expect(focusedPlateControl()).toBe('concentration');

            expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        });

        it('keeps focus in the sheet when a control only the tall plate has goes', async () => {
            await renderScreen('brenna');
            page.focusOn('[data-plate-control="rest"]');

            await scrollSheet(80);

            expect(focusedTestId()).toBe('sheet-body');

            expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        });

        it('moves focus to the selected tab when the section it was in goes', async () => {
            const { client } = await renderScreen('brenna');
            await fireEvent.press(screen.getByTestId('sheet-tab-spells'));
            page.focusOn('[aria-label="Two slots"]');

            await refreshSheet(api, client, withoutSpells(loadSheetFixture('brenna')));

            expect(focusedTestId()).toBe('sheet-tab-play');

            expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        });

        describe("on a warning's button", () => {
            const WARNINGS: SheetWarning[] = [
                { code: 'unresolved_reference', lead: 'A.', detail: 'B.', target_id: 'spell-1' },
                { code: 'resource_over_maximum', lead: 'C.', detail: 'D.', target_id: 'res-1' },
                { code: 'resource_over_maximum', lead: 'E.', detail: 'F.', target_id: 'res-2' },
            ];
            const LAST_ID = 'resource_over_maximum:res-2:E.:1';
            const LAST_FIX = `[data-warning-control="${LAST_ID}"]`;
            const focusedWarning = () => page.focusedAttribute('data-warning-control');

            beforeEach(() => {
                api.sheets.brenna = { ...loadSheetFixture('brenna'), warnings: WARNINGS };
            });

            it.each([
                [390, 820],
                [390, 1440],
                [820, 390],
                [1440, 390],
            ])('keeps it on the same one from %i points to %i', async (from, to) => {
                await setWindow({ width: from });
                await renderScreen('brenna');
                page.focusOn(LAST_FIX);

                await setWindow({ width: to });

                expect(focusedWarning()).toBe(LAST_ID);

                expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
            });

            it('leaves it there when a refresh takes away the warnings above', async () => {
                const { client } = await renderScreen('brenna');
                page.focusOn(LAST_FIX);

                await refreshSheet(api, client, {
                    ...api.sheets.brenna,
                    warnings: WARNINGS.slice(2),
                });

                expect(focusedWarning()).toBe(LAST_ID);

                expect(page.focus).not.toHaveBeenCalled();
            });

            it('moves it to the selected tab when a refresh takes that warning away', async () => {
                const { client } = await renderScreen('brenna');
                page.focusOn(LAST_FIX);

                await refreshSheet(api, client, {
                    ...api.sheets.brenna,
                    warnings: WARNINGS.slice(0, 2),
                });

                expect(focusedTestId()).toBe('sheet-tab-play');

                expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
            });

            it('tells apart two warnings with the same code and target', async () => {
                api.sheets.brenna.warnings = [WARNINGS[1], WARNINGS[1]];
                await renderScreen('brenna');
                page.focusOn('[data-warning-control="resource_over_maximum:res-1:C.:2"]');

                await setWindow({ width: 820 });

                expect(focusedWarning()).toBe('resource_over_maximum:res-1:C.:2');
            });

            describe('when one of two with the same code and no target goes', () => {
                const [FIRST, SECOND] = ['A.', 'B.'].map((lead) => ({
                    code: 'unresolved_reference' as const,
                    lead,
                    detail: 'Gone.',
                    target_id: null,
                }));

                it.each([
                    ['stays on the one that is left', FIRST, SECOND, 'unresolved_reference::B.:1'],
                    ['leaves the first when that goes', FIRST, FIRST, null],
                    ['leaves the second when that goes', SECOND, SECOND, null],
                ])('%s', async (_what, removed, focused, expected) => {
                    api.sheets.brenna.warnings = [FIRST, SECOND];
                    const { client } = await renderScreen('brenna');
                    page.focusOn(
                        `[data-warning-control="unresolved_reference::${focused.lead}:1"]`,
                    );

                    await refreshSheet(api, client, {
                        ...api.sheets.brenna,
                        warnings: [FIRST, SECOND].filter((warning) => warning !== removed),
                    });

                    expect(focusedWarning()).toBe(expected);
                });
            });

            it('keeps it when the target has a character that means something in a selector', async () => {
                api.sheets.brenna.warnings = [{ ...WARNINGS[0], target_id: 'spell"1' }];
                await renderScreen('brenna');
                page.focusOn('[data-warning-control]');

                await setWindow({ width: 820 });

                expect(focusedWarning()).toBe('unresolved_reference:spell"1:A.:1');
            });
        });

        it("keeps focus on a casting card's uses as the cards pair up at 1024 and part again", async () => {
            await setWindow({ width: 1023 });
            await renderScreen('brenna');
            page.focusOn('[aria-label="Two slots"]');

            for (const width of [1024, 1023]) {
                await setWindow({ width });

                expect(page.focusedAttribute('aria-label')).toBe('Two slots');
            }

            expect(page.focus).not.toHaveBeenCalled();
        });

        it('moves focus to the Spells tab when the slot block only a phone has goes', async () => {
            await setWindow({ width: 719 });
            await renderScreen('alarra');
            await fireEvent.press(screen.getByTestId('sheet-tab-spells'));
            page.focusOn('[aria-label="1st-level slots"]');

            await setWindow({ width: 720 });

            expect(focusedTestId()).toBe('sheet-tab-spells');

            expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        });

        describe('on one of several status marks', () => {
            const focusedMark = () => page.focusedAttribute('aria-label');

            beforeEach(() => {
                api.sheets.brenna = {
                    ...loadSheetFixture('brenna'),
                    conditions: [activeCondition('poisoned', 'Poisoned')],
                    exhaustion_level: 2,
                };
            });

            it.each(['Poisoned', 'Exhaustion 2', 'Inspired'])(
                'keeps focus on %s as the phone and wide plates swap',
                async (mark) => {
                    await renderScreen('brenna');
                    page.focusOn(`[aria-label="${mark}, open status"]`);

                    for (const width of [820, 390]) {
                        await setWindow({ width });

                        expect(focusedMark()).toBe(`${mark}, open status`);
                    }

                    expect(page.focus.mock.calls).toEqual([
                        [{ preventScroll: true }],
                        [{ preventScroll: true }],
                    ]);
                },
            );

            it.each(['Poisoned', 'Exhaustion 2', 'Inspired'])(
                'moves focus from %s to the mark that stands for them all on a compact plate',
                async (mark) => {
                    await renderScreen('brenna');
                    page.focusOn(`[aria-label="${mark}, open status"]`);

                    await scrollSheet(80);

                    expect(focusedMark()).toBe('Poisoned +1. Poisoned, Exhaustion 2, open status');

                    await scrollSheet(0);

                    expect(focusedMark()).toBe('Poisoned, open status');
                },
            );

            // The server lets a condition have any key.
            it.each([
                ['exhaustion', 'Exhaustion 2'],
                ['inspiration', 'Inspired'],
            ])('keeps focus on its mark beside a condition keyed %s', async (key, mark) => {
                api.sheets.brenna.conditions = [activeCondition(key, 'Poisoned')];
                await renderScreen('brenna');
                page.focusOn(`[aria-label="${mark}, open status"]`);

                for (const width of [820, 390]) {
                    await setWindow({ width });

                    expect(focusedMark()).toBe(`${mark}, open status`);
                }
            });

            it('keeps focus on a mark that a compact plate shows alone', async () => {
                api.sheets.brenna.conditions = [];
                await renderScreen('brenna');
                page.focusOn('[aria-label="Exhaustion 2, open status"]');

                for (const y of [80, 0]) {
                    await scrollSheet(y);

                    expect(focusedMark()).toBe('Exhaustion 2, open status');
                }
            });

            it('moves focus to a mark that is left when a refresh ends the focused one', async () => {
                const { client } = await renderScreen('brenna');
                page.focusOn('[aria-label="Poisoned, open status"]');

                await refreshSheet(api, client, { ...api.sheets.brenna, conditions: [] });

                expect(focusedMark()).toBe('Exhaustion 2, open status');
            });

            it('keeps focus in the sheet when no status mark is left', async () => {
                await renderScreen('brenna');
                page.focusOn('[aria-label="Exhaustion 2, open status"]');
                // Enlarged text leaves a compact plate no room for one.
                await setWindow({ fontScale: 1.5 });

                await scrollSheet(80);

                expect(focusedTestId()).toBe('sheet-body');

                expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
            });
        });

        it('leaves focus alone when it is still there', async () => {
            await renderScreen('brenna');
            page.focusOn('[data-testid="sheet-tab-play"]');

            await scrollSheet(80);

            expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

            expect(focusedTestId()).toBe('sheet-tab-play');

            expect(page.focus).not.toHaveBeenCalled();
        });

        it('moves focus from a Spells tab that goes to the Play tab, once and without scrolling', async () => {
            const { client } = await renderScreen('brenna');
            await moveToSpells();
            page.focus.mockClear();

            await refreshSheet(api, client, withoutSpells(loadSheetFixture('brenna')));

            expect(focusedTestId()).toBe('sheet-tab-play');

            expect(page.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        });

        it('leaves focus alone when Spells goes without it, such as after a click on the page', async () => {
            const { client } = await renderScreen('brenna');
            await moveToSpells();
            page.blur();
            page.focus.mockClear();

            await refreshSheet(api, client, withoutSpells(loadSheetFixture('brenna')));

            expect(screen.queryByTestId('sheet-tab-spells')).toBeNull();

            expect(page.focus).not.toHaveBeenCalled();
        });
    });

    it('lets controls inside the scroll view handle taps while the soft keyboard is open', async () => {
        await open('/characters/brenna?tab=spells');

        expect(screen.getByTestId('sheet-scroll')).toHaveProp(
            'keyboardShouldPersistTaps',
            'handled',
        );
    });

    it('ends the page above the keyboard while it is up, so typing stays in view', async () => {
        await open('/characters/brenna?tab=character');
        const space = screen.getByTestId('sheet-keyboard-space');

        await act(async () => {
            DeviceEventEmitter.emit('keyboardWillShow', {
                duration: 0,
                endCoordinates: { screenX: 0, screenY: 544, width: 390, height: 300 },
            });
        });

        expect(space).toHaveStyle({ paddingBottom: 300 });

        // Turning the phone moves the keyboard before it resizes the window.
        await act(async () => {
            DeviceEventEmitter.emit('keyboardWillShow', {
                duration: 0,
                endCoordinates: { screenX: 0, screenY: 150, width: 844, height: 240 },
            });
        });

        expect(space).toHaveStyle({ paddingBottom: 0 });

        await setWindow({ width: 844, height: 390 });

        expect(space).toHaveStyle({ paddingBottom: 240 });

        await act(async () => {
            DeviceEventEmitter.emit('keyboardWillHide', null);
        });

        expect(space).toHaveStyle({ paddingBottom: 0 });
    });
});
