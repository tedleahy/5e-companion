import { loadWriteExamples } from '@/test-utils/sheet-fixtures';

import type { SheetWrites } from './character-sheet-writes';
import {
    CHARACTER_SEARCH_MAX_LENGTH,
    clampCharacterSearch,
    fetchCharacterSheet,
    sendSheetWrite,
} from './characters';

/** How the API counts a search's length. */
function codePoints(text: string): number {
    return Array.from(text).length;
}

describe('clampCharacterSearch', () => {
    it.each([
        ['an empty search', ''],
        ['a short search', 'thorn'],
        ['exactly the limit', 'a'.repeat(100)],
        ['100 emoji, each one code point but two UTF-16 units', '🐈'.repeat(100)],
    ])('leaves %s alone', (_description, search) => {
        expect(clampCharacterSearch(search)).toBe(search);
    });

    it('trims surrounding whitespace', () => {
        expect(clampCharacterSearch('  thorn \n')).toBe('thorn');
    });

    it('leaves surrounding whitespace out of the count', () => {
        const search = 'a'.repeat(CHARACTER_SEARCH_MAX_LENGTH);

        expect(clampCharacterSearch(`   ${search}   `)).toBe(search);
    });

    it('cuts a long search to the limit in code points', () => {
        expect(clampCharacterSearch('a'.repeat(150))).toBe('a'.repeat(CHARACTER_SEARCH_MAX_LENGTH));
    });

    it.each([
        ['a flag', '🇬🇧'],
        ['a joined emoji', '👩‍👩‍👧'],
        ['a letter with a combining accent', 'e\u0301'],
    ])('drops %s whole when the limit falls inside it', (_description, grapheme) => {
        const clamped = clampCharacterSearch(`${'a'.repeat(99)}${grapheme}`);

        expect(clamped).toBe('a'.repeat(99));

        expect(codePoints(clamped)).toBeLessThanOrEqual(CHARACTER_SEARCH_MAX_LENGTH);
    });

    it('keeps a grapheme that ends exactly at the limit', () => {
        const search = `${'a'.repeat(98)}🇬🇧b`;

        expect(clampCharacterSearch(search)).toBe(`${'a'.repeat(98)}🇬🇧`);
    });

    it('trims a space left at the end of the cut', () => {
        expect(clampCharacterSearch(`${'a'.repeat(99)} bcd`)).toBe('a'.repeat(99));
    });
});

describe('one character', () => {
    beforeEach(() => {
        process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
        process.env.EXPO_PUBLIC_API_TOKEN = 'test-token';
        globalThis.fetch = jest.fn(
            async () => ({ ok: true, status: 200, json: async () => ({ id: '7' }) }) as Response,
        );
    });

    afterEach(() => {
        delete process.env.EXPO_PUBLIC_API_URL;
        delete process.env.EXPO_PUBLIC_API_TOKEN;
    });

    it.each(['notes', 'resources', 'money', 'hit-points', 'status', 'rest'] as const)(
        'sends every change in the %s examples as the contract has it',
        async (file) => {
            const examples = loadWriteExamples(file);
            for (const { before, request } of examples) {
                const path = request.path.split('/').slice(5).join('/') as keyof SheetWrites;
                await sendSheetWrite(before.id, path, request.body as SheetWrites[typeof path]);
            }

            const sent = jest.mocked(globalThis.fetch).mock.calls.map(([url, init]) => ({
                method: init!.method,
                path: String(url).replace('http://api.test', ''),
                body: JSON.parse(String(init!.body)),
            }));
            expect(sent).toEqual(examples.map(({ request }) => request));
        },
    );

    it('requests one character with the token and the signal', async () => {
        const { signal } = new AbortController();

        await expect(fetchCharacterSheet('7', signal)).resolves.toEqual({ id: '7' });

        expect(globalThis.fetch).toHaveBeenCalledWith('http://api.test/api/v1/characters/7', {
            headers: { Accept: 'application/json', Authorization: 'Bearer test-token' },
            signal,
        });
    });

    it('keeps an odd id from a link inside the path', async () => {
        await fetchCharacterSheet('../sessions?all=1');

        expect(jest.mocked(globalThis.fetch).mock.calls[0][0]).toBe(
            'http://api.test/api/v1/characters/..%2Fsessions%3Fall%3D1',
        );
    });

    it.each(['.', '..'])('answers not found for %s, which would climb the path', async (id) => {
        await expect(fetchCharacterSheet(id)).rejects.toMatchObject({ status: 404 });

        expect(globalThis.fetch).not.toHaveBeenCalled();
    });
});
