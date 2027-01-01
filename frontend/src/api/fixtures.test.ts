import { loadWriteExamples } from '@/test-utils/sheet-fixtures';

import { fetchCharacterList, fetchCharacterSheet, previewRest, sendSheetWrite } from './characters';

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

    // Every change here starts from the golden Brenna, so the order of these matters: the module
    // keeps what was saved, as Rails would.
    it('saves a change the shared examples show, on the sheet and in the list', async () => {
        const [spend, , overspend] = loadWriteExamples('money');

        const saved = await sendSheetWrite('brenna', 'money', {
            lock_version: 0,
            kind: 'spend',
            coin: 'gold',
            amount: 15,
        });

        expect(saved).toEqual(spend.after);

        await expect(fetchCharacterSheet('brenna')).resolves.toEqual(saved);

        const { characters } = await fetchCharacterList({ sort: 'level' });

        expect(characters.find(({ id }) => id === 'brenna')).toEqual(saved);

        // The refusal's example starts from the 97 gold that are left.
        await expect(
            sendSheetWrite('brenna', 'money', {
                lock_version: 1,
                kind: 'spend',
                coin: 'gold',
                amount: 98,
            }),
        ).rejects.toMatchObject({
            status: 422,
            ...overspend.response.body!.error,
        });
    });

    it('refuses a change that no example shows, and saves nothing', async () => {
        const before = await fetchCharacterSheet('thorn');

        await expect(
            sendSheetWrite('thorn', 'notes', { lock_version: 0, notes: 'Not in the examples' }),
        ).rejects.toMatchObject({
            status: 422,
            code: 'invalid_input',
            message: 'Fixture mode has no example of this change.',
        });

        await expect(fetchCharacterSheet('thorn')).resolves.toEqual(before);
    });

    it('previews a rest the shared examples show, and saves nothing', async () => {
        const rests = loadWriteExamples('rest');
        const { preview } = rests.find(({ request }) => request.path.includes('alarra'))!;
        const before = await fetchCharacterSheet('alarra');

        await expect(
            previewRest('alarra', {
                lock_version: 0,
                length: 'long',
                recovery: null,
                ate_and_drank: null,
            }),
        ).resolves.toEqual(preview);

        await expect(fetchCharacterSheet('alarra')).resolves.toEqual(before);

        await expect(
            previewRest('alarra', { lock_version: 0, length: 'short', hit_dice: [] }),
        ).rejects.toMatchObject({
            status: 422,
            message: 'Fixture mode has no example of this change.',
        });
    });
});
