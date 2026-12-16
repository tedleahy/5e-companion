import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { AccessibilityInfo, Platform, View } from 'react-native';

import CharacterSheetRoute from '@/app/characters/[id]';
import CharactersRoute from '@/app/index';
import { SEARCH_DEBOUNCE_MS } from '@/hooks/use-character-list';
import { createTestQueryClient } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

// After the screens, because it replaces Reanimated with a mock that has no useReducedMotion.
import { renderRouter } from 'expo-router/testing-library';

/** How the mocked API answers for a character: a status, or null to never answer. */
let sheetStatus: number | null;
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
    const app = renderRouter(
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
    await app;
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

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
        const { pathname } = new URL(String(input));
        paths.push(pathname);
        const isList = pathname === '/api/v1/characters';
        if (!isList && sheetStatus === null) return new Promise<Response>(() => {});

        const status = isList ? 200 : sheetStatus!;
        const body = isList ? { characters: [brenna], drafts: [] } : brenna;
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
        await open('/characters/brenna');

        expect(screen.getByRole('heading', { name: 'API settings missing' })).toBeOnTheScreen();

        expect(screen.getByText('EXPO_PUBLIC_API_URL')).toBeOnTheScreen();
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
