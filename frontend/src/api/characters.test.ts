import {
    CHARACTER_SEARCH_MAX_LENGTH,
    clampCharacterSearch,
    fetchCharacterSheet,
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

describe('fetchCharacterSheet', () => {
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
