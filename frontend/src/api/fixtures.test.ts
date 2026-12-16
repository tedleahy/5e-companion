import { fetchCharacterList, fetchCharacterSheet } from './characters';

beforeEach(() => {
    process.env.EXPO_PUBLIC_FIXTURES = 'true';
    globalThis.fetch = jest.fn();
});

afterEach(() => {
    delete process.env.EXPO_PUBLIC_FIXTURES;
    expect(globalThis.fetch).not.toHaveBeenCalled();
});

describe('fixture mode', () => {
    it('lists the four fixtures, highest level first', async () => {
        const { characters, drafts } = await fetchCharacterList({ sort: 'level' });

        expect(characters.map(({ id, total_level }) => [id, total_level])).toEqual([
            ['thorn', 8],
            ['alarra', 7],
            ['vesper', 7],
            ['brenna', 6],
        ]);

        expect(drafts).toEqual([]);
    });

    it.each([
        ['thorn', 'Thorn Grimsby'],
        ['alarra', 'Alarra Vane'],
        ['vesper', 'Vesper Quill'],
        ['brenna', 'Brenna Duskhollow'],
    ])('answers %s with that whole sheet', async (id, name) => {
        await expect(fetchCharacterSheet(id)).resolves.toMatchObject({
            id,
            name,
            abilities: expect.any(Array),
        });
    });

    it('answers any other id as the API answers a missing character', async () => {
        await expect(fetchCharacterSheet('mudge')).rejects.toMatchObject({
            name: 'ApiError',
            status: 404,
            code: 'not_found',
        });
    });

    it('never answers for the id "loading"', async () => {
        const settled = jest.fn();
        fetchCharacterSheet('loading').then(settled, settled);

        await new Promise((resolve) => setTimeout(resolve, 20));

        expect(settled).not.toHaveBeenCalled();
    });
});
