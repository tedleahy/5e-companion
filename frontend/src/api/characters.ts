import { hashKey } from '@tanstack/react-query';
import { splitGraphemes } from 'unicode-segmenter/grapheme';

import type { CharacterSheet } from './character-sheet';
import type { RestPreview, RestWrite, SheetWrites } from './character-sheet-writes';
import { ApiError, apiFetch } from './client';

/** `level` puts the highest total level first. Both sorts then order by name. */
export type CharacterSort = 'level' | 'name';

/** The API's maximum trimmed name-search length, counted in Unicode code points. */
export const CHARACTER_SEARCH_MAX_LENGTH = 100;

/**
 * Trims a search and shortens it to `CHARACTER_SEARCH_MAX_LENGTH`, which a longer search would
 * fail with a 400. Whole graphemes are dropped from the end, so a flag, a joined emoji or an
 * accented letter is never cut in half.
 *
 * @param search - The search as typed, surrounding whitespace and all.
 */
export function clampCharacterSearch(search: string): string {
    const trimmed = search.trim();
    // The API counts code points, which is what Array.from splits a string into.
    if (Array.from(trimmed).length <= CHARACTER_SEARCH_MAX_LENGTH) return trimmed;

    let clamped = '';
    let codePoints = 0;
    for (const grapheme of splitGraphemes(trimmed)) {
        codePoints += Array.from(grapheme).length;
        if (codePoints > CHARACTER_SEARCH_MAX_LENGTH) break;
        clamped += grapheme;
    }

    // The cut can land just after a space, which the API would trim anyway.
    return clamped.trimEnd();
}

export type CharacterClassSummary = {
    name: string;
    level: number;
    subclass_name: string | null;
};

/** A character as the list returns it, with only what a list row shows. */
export type CharacterSummary = {
    id: string;
    name: string;
    ancestry: {
        race_name: string | null;
        subrace_name: string | null;
    };
    /** In the character's stored order. Empty for a character with no classes. */
    classes: CharacterClassSummary[];
    /** 0 when the character has no classes. */
    total_level: number;
    hit_points: {
        current: number | null;
        maximum: number | null;
        temporary: number;
    };
};

/** A new character that the player hasn't finished creating. */
export type CreationDraft = {
    id: string;
    kind: 'creation';
    name: string | null;
    completed_choices: number;
    total_choices: number;
    next_step: string;
};

/** A level-up that the player has started but not confirmed. */
export type LevelUpDraft = {
    id: string;
    kind: 'level_up';
    character_id: string;
    character_name: string;
    from_level: number;
    to_level: number;
    completed_choices: number;
    total_choices: number;
    next_step: string;
};

export type Draft = CreationDraft | LevelUpDraft;

/** The body of `GET /api/v1/characters`. */
export type CharacterList = {
    characters: CharacterSummary[];
    drafts: Draft[];
};

/** The query parameters for `GET /api/v1/characters`. */
export type CharacterListParams = {
    /** A trimmed, non-blank name search of at most 100 code points, or undefined for every character. */
    q?: string;
    sort: CharacterSort;
};

/**
 * The golden fixtures when `EXPO_PUBLIC_FIXTURES` is `true`, which then answer instead of the API,
 * or null.
 */
function fixtures(): typeof import('./fixtures') | null {
    if (process.env.EXPO_PUBLIC_FIXTURES === 'true') {
        // Inside the branch, so that a release build without the setting drops the fixtures along
        // with it. An import() would too, but Jest can't run one.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('./fixtures');
    }
    return null;
}

/** What the query key of every character list starts with, whatever its search and sort. */
export const CHARACTER_LISTS_KEY = ['characters', 'list'] as const;

/**
 * The query key for one search and sort. Everything under `['characters']` shares a prefix.
 *
 * @param params.q - The trimmed name search, or undefined to cache the whole list.
 * @param params.sort - The character order that distinguishes this cache entry.
 */
export function characterListQueryKey({ q, sort }: CharacterListParams) {
    return [...CHARACTER_LISTS_KEY, { q, sort }] as const;
}

/**
 * Fetches the character list. Throws as `apiFetch` does. Fixture mode ignores the search and sort.
 *
 * @param params.q - The trimmed name search, or undefined to fetch every character.
 * @param params.sort - The order to request from the API.
 * @param signal - Cancels the request when its results are no longer needed.
 */
export async function fetchCharacterList(
    { q, sort }: CharacterListParams,
    signal?: AbortSignal,
): Promise<CharacterList> {
    const fixtureMode = fixtures();
    if (fixtureMode) return fixtureMode.fixtureList();

    return apiFetch<CharacterList>('/api/v1/characters', { query: { q, sort }, signal });
}

/** What the query key of every character's sheet starts with. */
export const CHARACTER_SHEETS_KEY = ['characters', 'sheet'] as const;

/** The query key for one character's sheet. */
export function characterSheetQueryKey(id: string) {
    return [...CHARACTER_SHEETS_KEY, id] as const;
}

/**
 * Fetches everything on one character's sheet. Throws as `apiFetch` does, with a 404 for a character
 * that doesn't exist or belongs to someone else.
 *
 * @param id - The character's id, which may be anything when it came from a link.
 * @param signal - Cancels the request when the sheet is no longer needed.
 */
export async function fetchCharacterSheet(
    id: string,
    signal?: AbortSignal,
): Promise<CharacterSheet> {
    const fixtureMode = fixtures();
    if (fixtureMode) return fixtureMode.fixtureSheet(id);

    return apiFetch<CharacterSheet>(characterPath(id), { signal });
}

/**
 * Sends one change to a character sheet and returns the whole sheet afterwards. Throws as `apiFetch`
 * does. `characterWriter` sends every change the player makes, so that they take turns.
 *
 * @param id - The character to change.
 * @param path - Which request it is, by its path under the character.
 * @param body - The change, and the version of the sheet it applies to.
 * @param signal - Stops waiting for the reply. The change may still be saved.
 */
export async function sendSheetWrite<Path extends keyof SheetWrites>(
    id: string,
    path: Path,
    body: SheetWrites[Path],
    signal?: AbortSignal,
): Promise<CharacterSheet> {
    const fixtureMode = fixtures();
    if (fixtureMode) return fixtureMode.fixtureWrite(id, path, body);

    // These three replace a value. The others add to one or take from it.
    const replaces = path === 'notes' || path === 'status' || path.startsWith('resources/');
    return apiFetch<CharacterSheet>(`${characterPath(id)}/${path}`, {
        method: replaces ? 'PATCH' : 'POST',
        body,
        signal,
    });
}

/**
 * Asks what a rest would do, which saves nothing. Throws as `apiFetch` does, with a 409 when the sheet
 * has changed since `body.lock_version`.
 *
 * @param id - The character who rests.
 * @param body - The rest, as `sendSheetWrite` would take it.
 * @param signal - Cancels the request when the player has chosen something else.
 */
export async function previewRest(
    id: string,
    body: RestWrite,
    signal?: AbortSignal,
): Promise<RestPreview> {
    const fixtureMode = fixtures();
    if (fixtureMode) return fixtureMode.fixtureRestPreview(id, body);

    const path = `${characterPath(id)}/rest/preview`;
    return apiFetch<RestPreview>(path, { method: 'POST', body, signal });
}

/** Whether two sheets or two changes are the same once their versions are left out. */
export function sameApartFromVersion(one: object, other: object): boolean {
    // Unlike JSON.stringify, hashKey ignores the order of the fields.
    const [left, right] = [one, other].map((value) =>
        hashKey([{ ...value, lock_version: undefined }]),
    );
    return left === right;
}

/** The API path of one character. Throws a 404 for an id that would lead somewhere else. */
function characterPath(id: string): string {
    // Encoding leaves dots alone, and the URL would resolve these to a different endpoint.
    if (id === '.' || id === '..') throw new ApiError(404, 'not_found', 'Not a character id.');

    return `/api/v1/characters/${encodeURIComponent(id)}`;
}
