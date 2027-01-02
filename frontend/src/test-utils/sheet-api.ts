import type { QueryClient } from '@tanstack/react-query';
import { act } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';

import rests from '../../../contracts/character-sheet/writes/rest.json';

import { loadSheetFixture } from './sheet-fixtures';

/** What the fake API serves, which a test can change at any time, and what it was asked for. */
export type SheetApi = {
    /** The sheets there are, by character id. */
    sheets: Record<string, CharacterSheet>;
    /** How a request for a sheet that exists is answered: a status, or null to never answer. */
    sheetStatus: number | null;
    /** The error that every change is refused with. 500 by default. */
    saveStatus: number;
    /** The path of every request sent, oldest first. */
    paths: string[];
    /**
     * Makes requests for a sheet wait from now on, and returns what answers them. That answers later
     * ones straight away too, all with the sheet itself.
     */
    holdSheet: () => () => void;
};

/** Two of Brenna's hit dice, without a roll. */
const REST_PREVIEW = rests.find(
    ({ name }) => name === 'a short rest can be previewed on an estimate but not taken on one',
)!.preview;

/** Puts back what `startSheetApi` replaced. */
let restore = () => {};

/**
 * Starts a fake API and a fake clock, for tests of a whole sheet. It serves every sheet fixture
 * under its own id, answers 404 for any other id, and lists Brenna alone. Every rest is previewed as
 * Brenna's with two dice. Call it before each test, and `stopSheetApi` after.
 */
export function startSheetApi(): SheetApi {
    jest.useFakeTimers();
    const { fetch } = globalThis;
    const url = process.env.EXPO_PUBLIC_API_URL;
    const token = process.env.EXPO_PUBLIC_API_TOKEN;
    restore = () => {
        globalThis.fetch = fetch;
        setEnv('EXPO_PUBLIC_API_URL', url);
        setEnv('EXPO_PUBLIC_API_TOKEN', token);
    };
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
    process.env.EXPO_PUBLIC_API_TOKEN = 'test-token';

    const fixtures = (['brenna', 'thorn', 'alarra', 'vesper'] as const).map(loadSheetFixture);
    const api: SheetApi = {
        sheets: Object.fromEntries(fixtures.map((sheet) => [sheet.id, sheet])),
        sheetStatus: 200,
        saveStatus: 500,
        paths: [],
        holdSheet: () => {
            let release = () => {};
            held = new Promise((resolve) => {
                release = resolve;
            });
            api.sheetStatus = 200;
            return release;
        },
    };
    let held = Promise.resolve();
    const list = { characters: [loadSheetFixture('brenna')], drafts: [] };

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { pathname } = new URL(String(input));
        api.paths.push(pathname);
        if (init?.method === 'PATCH') return respond(api.saveStatus, null);
        if (pathname === '/api/v1/characters') return respond(200, list);
        if (pathname.endsWith('/rest/preview')) return respond(200, REST_PREVIEW);

        const sheet = api.sheets[pathname.replace('/api/v1/characters/', '')];
        if (api.sheetStatus === null) return new Promise<Response>(() => {});

        await held;
        return respond(sheet ? api.sheetStatus : 404, sheet);
    });

    return api;
}

/** Sets an environment variable, or removes it, as assigning undefined would store the word. */
function setEnv(name: string, value: string | undefined) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
}

function respond(status: number, body: unknown) {
    return {
        ok: status === 200,
        status,
        json: async () => body,
        text: async () => JSON.stringify({ error: { code: 'error', message: 'Failed' } }),
    } as Response;
}

/** Undoes `startSheetApi`, along with any other Jest mocks the test made. */
export function stopSheetApi() {
    jest.restoreAllMocks();
    jest.useRealTimers();
    restore();
}

/**
 * Moves the fake clock on, letting responses arrive and the screen take them in.
 *
 * @param ms - How far to move it. By default, only what's already due happens.
 */
export async function settle(ms = 0) {
    await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
    });
}

/**
 * Serves a changed sheet in place of the one with its id, and refreshes that on screen.
 *
 * @param api - The fake API, from `startSheetApi`.
 * @param client - The query client the screen was rendered with.
 * @param sheet - The sheet to serve from now on.
 */
export async function refreshSheet(api: SheetApi, client: QueryClient, sheet: CharacterSheet) {
    api.sheets[sheet.id] = sheet;
    await act(async () => {
        await client.invalidateQueries({ queryKey: characterSheetQueryKey(sheet.id) });
    });
    await settle();
}
