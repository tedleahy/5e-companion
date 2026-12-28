import type { QueryClient } from '@tanstack/react-query';

import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

import type { CharacterSheet } from './character-sheet';
import { characterWriter, type CharacterWriter } from './character-writer';
import { characterListQueryKey, characterSheetQueryKey, fetchCharacterSheet } from './characters';

const PACT = 'resources/brenna-res-pact';
const RING = 'resources/brenna-res-ring';
const STALE = { error: { code: 'stale_version' } };

let requests: HeldRequest[];
let client: QueryClient;
let writer: CharacterWriter;

/** Brenna's golden sheet at version 0, as it opens. */
let brenna: CharacterSheet;

beforeEach(() => {
    requests = holdRequests();
    client = createTestQueryClient();
    brenna = loadSheetFixture('brenna');
    client.setQueryData(characterSheetQueryKey('brenna'), brenna);
    writer = characterWriter(client, 'brenna');
});

afterEach(() => {
    client.clear();
    stopHoldingRequests();
});

/** The sheet that the app shows. */
function shown(id = 'brenna') {
    return client.getQueryData<CharacterSheet>(characterSheetQueryKey(id));
}

/** Each request sent so far, as its method, path and body. */
function sent() {
    return requests.map(({ method, path, body }) => ({ method, path, body }));
}

/** The last request sent. */
function last() {
    return requests[requests.length - 1];
}

/** Lets the writer act on what it has been given. */
async function flush() {
    await jest.advanceTimersByTimeAsync(0);
}

/** Answers the last request. */
async function respond(status: number, body: object) {
    await flush();
    await last().respond(status, body);
}

/** Loses the reply to the last request. */
async function drop() {
    await flush();
    await last().drop();
}

function setPactSlots(current: number, lock_version = 0) {
    return writer.submit(PACT, { lock_version, current });
}

function spendGold(amount: number, lock_version = 0) {
    return writer.submit('money', { lock_version, kind: 'spend', coin: 'gold', amount });
}

/** Types a note and asks for it to be saved. */
function saveNote(text: string) {
    writer.editNotes(text);
    writer.saveNotes();
}

describe('taking turns', () => {
    it('saves a slow note, then a counter, and ignores an older read that finishes last', async () => {
        const read = client.fetchQuery({
            queryKey: characterSheetQueryKey('brenna'),
            queryFn: () => fetchCharacterSheet('brenna'),
        });
        saveNote('The bridge is out.');
        void setPactSlots(0);
        await flush();

        expect(sent()).toEqual([
            { method: 'GET', path: 'brenna', body: undefined },
            {
                method: 'PATCH',
                path: 'brenna/notes',
                body: { lock_version: 0, notes: 'The bridge is out.' },
            },
        ]);

        const noted = { ...brenna, lock_version: 1, notes: 'The bridge is out.' };
        await requests[1].respond(200, noted);

        expect(shown()).toEqual(noted);

        expect(sent()[2]).toEqual({
            method: 'PATCH',
            path: 'brenna/resources/brenna-res-pact',
            body: { lock_version: 1, current: 0 },
        });

        const spent = { ...noted, lock_version: 2, inspiration: !noted.inspiration };
        await requests[2].respond(200, spent);
        await requests[0].respond(200, brenna);
        await read;

        expect(shown()).toEqual(spent);

        expect(requests).toHaveLength(3);
    });

    it('moves a change made on a sheet that one of our own saves has just replaced', async () => {
        void setPactSlots(0);
        await respond(200, { ...brenna, lock_version: 1 });

        // The screen hasn't drawn version 1 yet.
        void spendGold(15, 0);
        await flush();

        expect(last().body).toMatchObject({ lock_version: 1, amount: 15 });
    });

    it('sends the first of several rapid counter changes, then only the latest', async () => {
        void setPactSlots(1);
        void setPactSlots(0);
        void setPactSlots(1);
        void writer.submit(RING, { lock_version: 0, current: 2 });
        const latest = setPactSlots(2);

        expect(writer.getState().saving[PACT]).toEqual({ lock_version: 0, current: 2 });

        await respond(200, { ...brenna, lock_version: 1 });

        expect(last().body).toEqual({ lock_version: 1, current: 2 });

        const saved = { ...brenna, lock_version: 2 };
        await respond(200, saved);

        await expect(latest).resolves.toEqual(saved);

        expect(writer.getState().saving[PACT]).toBeUndefined();

        expect(sent().map(({ path }) => path)).toEqual([
            'brenna/resources/brenna-res-pact',
            'brenna/resources/brenna-res-pact',
            'brenna/resources/brenna-res-ring',
        ]);
    });

    it('sends a repeated confirmation once, and tells both when it is saved', async () => {
        const first = spendGold(15);
        const repeat = spendGold(15);
        const saved = { ...brenna, lock_version: 1 };
        await respond(200, saved);

        await expect(Promise.all([first, repeat])).resolves.toEqual([saved, saved]);

        expect(requests).toHaveLength(1);
    });

    it("keeps one character's changes, failures and draft from another's", async () => {
        client.setQueryData(characterSheetQueryKey('thorn'), loadSheetFixture('thorn'));
        const thorn = characterWriter(client, 'thorn');
        writer.editNotes('Only on Brenna');
        void spendGold(15);
        void thorn.submit('status', { lock_version: 0, kind: 'set_exhaustion', level: 1 });
        await flush();

        expect(sent().map(({ path }) => path)).toEqual(['brenna/money', 'thorn/status']);

        await requests[0].respond(422, {
            error: { code: 'invalid_input', message: 'Only 12 gold to spend.' },
        });

        expect(thorn.getState()).toEqual({
            saving: { status: { lock_version: 0, kind: 'set_exhaustion', level: 1 } },
            failures: {},
            notes: { draft: null, saved: false, conflict: null },
        });

        // The screen that comes back asks for its writer again.
        expect(characterWriter(client, 'brenna').getState()).toMatchObject({
            failures: { money: { reason: 'refused' } },
            notes: { draft: 'Only on Brenna' },
        });
    });
});

describe('the character list', () => {
    const lists = [
        characterListQueryKey({ sort: 'level' }),
        characterListQueryKey({ q: 'brenna', sort: 'name' }),
    ];

    /** Whether each cached list is waiting to be fetched again. */
    function outdated() {
        return lists.map((queryKey) => client.getQueryState(queryKey)?.isInvalidated);
    }

    beforeEach(() => {
        lists.forEach((queryKey) =>
            client.setQueryData(queryKey, { characters: [brenna], drafts: [] }),
        );
    });

    it('is refreshed under every search when hit points change, and not otherwise', async () => {
        void spendGold(15);
        await respond(200, { ...brenna, lock_version: 1 });

        expect(outdated()).toEqual([false, false]);

        void writer.submit('hit_points', { lock_version: 1, kind: 'damage', amount: 7 });
        await respond(200, {
            ...brenna,
            lock_version: 2,
            hit_points: { ...brenna.hit_points, current: 29, temporary: 0 },
        });

        expect(outdated()).toEqual([true, true]);
    });

    it('is refreshed for damage whose reply was lost, once the sheet can be fetched', async () => {
        void writer.submit('hit_points', { lock_version: 0, kind: 'damage', amount: 7 });
        await drop();
        await drop();

        expect(outdated()).toEqual([false, false]);

        const hurt = {
            ...brenna,
            lock_version: 1,
            hit_points: { ...brenna.hit_points, current: 29, temporary: 0 },
        };
        // An ordinary refresh finds out first.
        client.setQueryData(characterSheetQueryKey('brenna'), hurt);
        void setPactSlots(0, 1);
        await respond(200, hurt);
        await respond(200, { ...hurt, lock_version: 2 });

        expect(outdated()).toEqual([true, true]);
    });
});

describe('when a change fails', () => {
    it('keeps what was entered beside the reason Rails gave, until it is dismissed', async () => {
        const result = spendGold(900);
        await respond(422, {
            error: { code: 'invalid_input', message: 'Only 112 gold to spend.' },
        });

        await expect(result).resolves.toBeNull();

        expect(writer.getState()).toEqual({
            notes: expect.any(Object),
            saving: {},
            failures: {
                money: {
                    reason: 'refused',
                    error: expect.objectContaining({ message: 'Only 112 gold to spend.' }),
                    body: { lock_version: 0, kind: 'spend', coin: 'gold', amount: 900 },
                },
            },
        });

        expect(shown()).toEqual(brenna);

        expect(requests).toHaveLength(1);

        writer.dismissFailure('money');

        expect(writer.getState().failures).toEqual({});
    });

    it('clears a failure on the next attempt', async () => {
        void spendGold(900);
        await respond(422, { error: { code: 'invalid_input', message: 'Too much.' } });
        void spendGold(15);

        expect(writer.getState().failures).toEqual({});
    });

    it('forgets a refused count when a later one is saved', async () => {
        void setPactSlots(3);
        void setPactSlots(1);
        await respond(422, { error: { code: 'invalid_input', message: 'Too many.' } });
        await respond(200, { ...brenna, lock_version: 1 });

        expect(writer.getState().failures).toEqual({});
    });

    it('fetches the sheet after a lost reply, and never spends again by itself', async () => {
        const result = spendGold(15);
        await drop();

        expect(sent()[1]).toEqual({ method: 'GET', path: 'brenna', body: undefined });

        const spent = { ...brenna, lock_version: 1, money: { ...brenna.money, gold: 97 } };
        await respond(200, spent);

        await expect(result).resolves.toBeNull();

        expect(shown()).toEqual(spent);

        expect(writer.getState().failures.money).toMatchObject({ reason: 'unconfirmed' });

        expect(requests).toHaveLength(2);
    });

    it('fetches the sheet itself instead of waiting for an older read', async () => {
        void client.fetchQuery({
            queryKey: characterSheetQueryKey('brenna'),
            queryFn: () => fetchCharacterSheet('brenna'),
        });
        void spendGold(15);
        await drop();
        await requests[0].respond(200, brenna);

        expect(sent()[2]).toEqual({ method: 'GET', path: 'brenna', body: undefined });

        await requests[2].respond(200, { ...brenna, lock_version: 1 });

        expect(shown()).toMatchObject({ lock_version: 1 });
    });

    it.each([
        ['a 502 after Rails may have saved', () => respond(502, {})],
        ['no reply in 15 seconds', () => jest.advanceTimersByTimeAsync(15_000)],
    ])('counts %s as unconfirmed', async (_description, fail) => {
        void spendGold(15);
        await fail();
        await respond(200, brenna);

        expect(writer.getState().failures.money).toMatchObject({ reason: 'unconfirmed' });

        expect(requests).toHaveLength(2);
    });

    it('fetches the sheet after a conflict, and sends nothing made on the old one', async () => {
        void spendGold(15);
        void setPactSlots(0);
        await respond(409, STALE);
        const newer = { ...brenna, lock_version: 5 };
        await respond(200, newer);

        expect(shown()).toEqual(newer);

        expect(writer.getState().failures).toMatchObject({
            money: { reason: 'stale' },
            [PACT]: { reason: 'stale' },
        });

        expect(sent().map(({ method }) => method)).toEqual(['POST', 'GET']);

        void spendGold(15, 5);
        await flush();

        expect(last().body).toMatchObject({ lock_version: 5 });
    });

    it('starts the next attempt with the fetch that failed, and sends it if nothing changed', async () => {
        void spendGold(15);
        await drop();
        await drop();

        expect(writer.getState().failures.money).toMatchObject({ reason: 'unreachable' });

        void spendGold(15);
        await flush();

        expect(last().method).toBe('GET');

        await respond(200, brenna);

        expect(last()).toMatchObject({ method: 'POST', body: { lock_version: 0, amount: 15 } });
    });

    it('does not spend twice when the first spend turns out to be saved', async () => {
        void spendGold(15);
        await drop();
        await drop();
        void spendGold(15);
        await respond(200, { ...brenna, lock_version: 1 });

        expect(writer.getState().failures.money).toMatchObject({ reason: 'stale' });

        expect(sent().filter(({ method }) => method === 'POST')).toHaveLength(1);
    });

    it('fetches a sheet that the cache has dropped before saving over it', async () => {
        writer.editNotes('Typed before leaving');
        client.removeQueries({ queryKey: characterSheetQueryKey('brenna') });
        writer.saveNotes();
        await respond(200, { ...brenna, lock_version: 4 });

        expect(last().body).toEqual({ lock_version: 4, notes: 'Typed before leaving' });
    });

    it('never moves a rest to a version its preview did not show', async () => {
        void setPactSlots(0);
        void writer.submit('rest', { lock_version: 0, length: 'short', hit_dice: [] });
        await respond(200, { ...brenna, lock_version: 1 });

        expect(writer.getState().failures.rest).toMatchObject({ reason: 'stale' });

        expect(requests).toHaveLength(1);
    });
});

describe('notes', () => {
    /** Brenna's sheet with another note, at a later version. */
    function withNote(notes: string | null, lock_version: number) {
        return { ...brenna, lock_version, notes };
    }

    it('counts as saved only once the latest text is', async () => {
        saveNote('First');
        await flush();
        writer.editNotes('First, then more');
        writer.saveNotes();
        await flush();

        expect(requests).toHaveLength(1);

        await respond(200, withNote('First', 1));

        expect(writer.getState()).toMatchObject({
            saving: { notes: { notes: 'First, then more' } },
            notes: { draft: 'First, then more', saved: false },
        });

        expect(last().body).toEqual({ lock_version: 1, notes: 'First, then more' });

        await respond(200, withNote('First, then more', 2));

        expect(writer.getState()).toEqual({
            saving: {},
            failures: {},
            notes: { draft: null, saved: true, conflict: null },
        });

        writer.editNotes('Typing again');

        expect(writer.getState().notes).toMatchObject({ draft: 'Typing again', saved: false });
    });

    it('clears the note, and sends nothing when there was none', async () => {
        saveNote('');
        await flush();

        expect(last().body).toEqual({ lock_version: 0, notes: null });

        await respond(200, withNote(null, 1));
        saveNote('');
        await flush();

        expect(writer.getState().notes).toMatchObject({ draft: null, saved: true });

        expect(requests).toHaveLength(1);
    });

    it('keeps the draft when a save fails, for another try', async () => {
        saveNote('Precious');
        await drop();
        await respond(200, brenna);

        expect(writer.getState()).toMatchObject({
            failures: { notes: { reason: 'unconfirmed' } },
            notes: { draft: 'Precious', saved: false },
        });

        writer.saveNotes();
        await flush();

        expect(last().body).toEqual({ lock_version: 0, notes: 'Precious' });
    });

    it('saves again on a newer version when only something else changed', async () => {
        saveNote('Mine');
        await respond(409, STALE);
        await respond(200, { ...brenna, lock_version: 3 });

        expect(last().body).toEqual({ lock_version: 3, notes: 'Mine' });

        await respond(200, withNote('Mine', 4));

        expect(writer.getState()).toEqual({
            saving: {},
            failures: {},
            notes: { draft: null, saved: true, conflict: null },
        });
    });

    it('gives up on a conflict that a refresh does not explain, instead of repeating it', async () => {
        saveNote('Mine');
        await respond(409, STALE);
        await respond(200, brenna);

        expect(writer.getState().failures.notes).toMatchObject({ reason: 'stale' });

        expect(requests).toHaveLength(2);
    });

    it('needs no choice when the other device wrote the same text', async () => {
        saveNote('Same');
        await respond(409, STALE);
        await respond(200, withNote('Same', 1));

        expect(writer.getState().notes).toEqual({ draft: null, saved: true, conflict: null });
    });

    it('counts a lost reply as saved when the note is there, and keeps what was typed since', async () => {
        saveNote('First');
        await flush();
        writer.editNotes('First, then more');
        await drop();
        await respond(200, withNote('First', 1));

        expect(writer.getState()).toEqual({
            saving: {},
            failures: {},
            notes: { draft: 'First, then more', saved: false, conflict: null },
        });
    });

    it('does not mistake its own lost save for another device, even once offline', async () => {
        saveNote('First');
        await drop();
        await drop();
        saveNote('First, then more');
        await respond(200, withNote('First', 1));

        expect(last().body).toEqual({ lock_version: 1, notes: 'First, then more' });
    });

    it('knows its own text when a save it gave up on arrives late', async () => {
        saveNote('First');
        await drop();
        await respond(200, brenna);
        saveNote('Second');
        await respond(409, STALE);
        await respond(200, withNote('First', 1));

        expect(last().body).toEqual({ lock_version: 1, notes: 'Second' });
    });

    describe('changed on another device', () => {
        beforeEach(async () => {
            saveNote('Mine');
            await respond(409, STALE);
            await respond(200, withNote('Theirs', 1));
        });

        it('waits for a choice, and only notes wait', async () => {
            expect(writer.getState().notes).toEqual({
                draft: 'Mine',
                saved: false,
                conflict: { saved: 'Theirs' },
            });

            saveNote('Mine, with more');

            expect(writer.getState().saving).toEqual({});

            await flush();

            expect(requests).toHaveLength(2);

            expect(writer.getState().notes).toMatchObject({
                draft: 'Mine, with more',
                conflict: { saved: 'Theirs' },
            });

            void setPactSlots(0, 1);
            await flush();

            expect(last().path).toBe('brenna/resources/brenna-res-pact');
        });

        it('drops the draft for the saved note', async () => {
            writer.keepSavedNote();
            writer.saveNotes();

            expect(writer.getState().notes).toEqual({ draft: null, saved: false, conflict: null });

            expect(requests).toHaveLength(2);

            // Typing on from the saved note is an ordinary change to it.
            saveNote('Theirs, and mine');
            await flush();

            expect(last().body).toEqual({ lock_version: 1, notes: 'Theirs, and mine' });
        });

        it('overwrites the saved note, and asks again if that changed in between', async () => {
            writer.overwriteSavedNote();
            await flush();

            expect(last().body).toEqual({ lock_version: 1, notes: 'Mine' });

            await respond(409, STALE);
            await respond(200, withNote('Theirs again', 2));

            expect(writer.getState().notes).toEqual({
                draft: 'Mine',
                saved: false,
                conflict: { saved: 'Theirs again' },
            });

            writer.overwriteSavedNote();
            await respond(200, withNote('Mine', 3));

            expect(writer.getState().notes).toEqual({ draft: null, saved: true, conflict: null });
        });
    });

    it('drops a save that was waiting when the player chose the saved note', async () => {
        saveNote('Mine');
        await flush();
        // An ordinary refresh brings the other device's note, and the player taps a counter on it.
        client.setQueryData(characterSheetQueryKey('brenna'), withNote('Theirs', 1));
        void setPactSlots(0, 1);
        saveNote('Mine, with more');
        await respond(409, STALE);
        await respond(200, withNote('Theirs', 1));
        writer.keepSavedNote();
        await flush();

        expect(last().path).toBe('brenna/resources/brenna-res-pact');

        await respond(200, withNote('Theirs', 2));

        expect(requests).toHaveLength(3);

        expect(writer.getState()).toMatchObject({
            notes: { draft: null, saved: false, conflict: null },
        });
    });
});
