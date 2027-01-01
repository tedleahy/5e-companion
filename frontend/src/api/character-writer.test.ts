import type { QueryClient } from '@tanstack/react-query';

import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

import type { CharacterSheet } from './character-sheet';
import type { RestWrite } from './character-sheet-writes';
import { characterWriter, type CharacterWriter } from './character-writer';
import {
    characterListQueryKey,
    characterSheetQueryKey,
    fetchCharacterList,
    fetchCharacterSheet,
    type CharacterList,
} from './characters';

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

    describe('a count that is not saved', () => {
        /** Brenna with a count of the ring at a version, as Rails would send her. */
        function ringAt(current: number, lock_version: number) {
            const resources = brenna.resources.map((resource) =>
                resource.id === 'brenna-res-ring' ? { ...resource, current } : resource,
            );
            return { ...brenna, lock_version, resources };
        }

        const setRing = (current: number, lock_version = 0) =>
            void writer.submit(RING, { lock_version, current });
        const failure = () => writer.getState().failures[RING];

        it('keeps the count that the first of several failed taps started from', async () => {
            setRing(2);
            setRing(1);
            await respond(500, {});
            await respond(200, ringAt(3, 0));
            await respond(500, {});
            await respond(200, ringAt(3, 0));

            expect(failure()).toMatchObject({ from: 3, body: { current: 1 } });
        });

        it('keeps that count when another device changes it between the taps', async () => {
            setRing(2);
            await flush();
            client.setQueryData(characterSheetQueryKey('brenna'), ringAt(4, 1));
            setRing(1);
            await respond(409, STALE);
            await respond(200, ringAt(4, 1));

            expect(failure()).toMatchObject({ reason: 'stale', from: 3, body: { current: 1 } });
        });

        it('starts from the count that an earlier tap saved', async () => {
            setRing(2);
            setRing(1);
            await respond(200, ringAt(2, 1));
            await respond(500, {});
            await respond(200, ringAt(2, 1));

            expect(failure()).toMatchObject({ from: 2, body: { current: 1 } });
        });

        it('starts from what this device had when another got in first', async () => {
            setRing(2);
            await respond(409, STALE);
            await respond(200, ringAt(1, 1));

            expect(failure()).toMatchObject({ reason: 'stale', from: 3, body: { current: 2 } });
        });

        it('is surely not saved when a tap after the lost one was saved', async () => {
            setRing(2);
            setRing(1);
            await respond(500, {});
            await respond(200, ringAt(3, 0));
            setRing(0);
            await respond(200, ringAt(1, 1));
            await respond(422, {});

            expect(failure()).toMatchObject({ reason: 'refused', from: 1, mayBeSaved: false });
        });

        it('says what made it, going by the last tap', async () => {
            for (const [current, source] of [
                [2, 'card'],
                [1, 'card'],
                [0, 'play'],
            ] as const) {
                void writer.submit(RING, { lock_version: 0, current }, source);
            }
            await respond(422, {});

            expect(failure()).toMatchObject({ source: 'card', body: { current: 2 } });

            await respond(422, {});

            expect(failure()).toMatchObject({ source: 'play', body: { current: 0 } });
        });

        it('is saved after all when the sheet has it once its reply is lost', async () => {
            const saved = writer.submit(RING, { lock_version: 0, current: 2 });
            await flush();
            await last().drop();
            await respond(200, ringAt(2, 1));

            expect(failure()).toBeUndefined();

            expect(await saved).toMatchObject({ lock_version: 1 });
        });

        it('is saved after all when the sheet has it after a conflict', async () => {
            // Chromium can send a save again by itself. Rails saves the first and refuses the second.
            setRing(2);
            await respond(409, STALE);
            await respond(200, ringAt(2, 1));

            expect(failure()).toBeUndefined();
        });

        it('is not sent again when another try finds it saved', async () => {
            setRing(2);
            await flush();
            await last().drop();
            await last().drop();

            expect(failure()).toMatchObject({ reason: 'unreachable' });

            setRing(2);
            await respond(200, ringAt(2, 1));

            expect(failure()).toBeUndefined();

            expect(sent().filter(({ method }) => method === 'PATCH')).toHaveLength(1);
        });

        it('is saved after all when an ordinary refresh brings it', async () => {
            setRing(2);
            await flush();
            await last().drop();
            await last().drop();
            client.setQueryData(characterSheetQueryKey('brenna'), ringAt(3, 1));

            expect(failure()).toMatchObject({ reason: 'unreachable' });

            client.setQueryData(characterSheetQueryKey('brenna'), ringAt(2, 2));

            expect(failure()).toBeUndefined();
        });

        it('does not take a lost count for a later one that failed', async () => {
            setRing(2);
            await flush();
            await last().drop();
            await last().drop();
            setRing(1);
            await respond(200, ringAt(3, 0));
            await respond(422, {});
            client.setQueryData(characterSheetQueryKey('brenna'), ringAt(2, 1));

            expect(failure()).toMatchObject({ reason: 'refused', body: { current: 1 } });
        });

        it('does not take the same count from another device for its own', async () => {
            // The reply to the first 2 is lost, but the next save settles what the ring has.
            setRing(2);
            await flush();
            await last().drop();
            await respond(200, ringAt(3, 0));
            setRing(4);
            await respond(200, ringAt(4, 1));

            // The tablet's sheet is already here, so this 2 is never sent.
            client.setQueryData(characterSheetQueryKey('brenna'), ringAt(2, 2));
            setRing(2, 1);
            await flush();

            expect(failure()).toMatchObject({ reason: 'stale', error: null });
        });
    });

    describe('when another device changes the same count between two taps', () => {
        /** Brenna once a tablet has spent a use of the ring too, from 3 to 2. */
        function ringUsedElsewhere() {
            const resources = brenna.resources.map((resource) =>
                resource.id === 'brenna-res-ring' ? { ...resource, current: 2 } : resource,
            );
            return { ...brenna, lock_version: 1, resources };
        }

        it.each([
            ['still waiting', () => void spendGold(15)],
            ['already being sent', () => {}],
        ])('does not send the second when the first is %s', async (_name, startEarlierSave) => {
            startEarlierSave();
            void writer.submit(RING, { lock_version: 0, current: 2 });
            await flush();
            client.setQueryData(characterSheetQueryKey('brenna'), ringUsedElsewhere());

            // The screen still shows this device's own 2, so the next tap makes it 1.
            expect(writer.getState().saving[RING]?.current).toBe(2);

            void writer.submit(RING, { lock_version: 1, current: 1 });
            await respond(409, STALE);
            await respond(200, ringUsedElsewhere());

            // Saving 1 would count two of the three uses.
            expect(requests).toHaveLength(2);

            expect(writer.getState().failures[RING]).toMatchObject({
                reason: 'stale',
                body: { current: 1 },
            });
        });

        it('treats steps of exhaustion the same way', async () => {
            void writer.submit('status', { lock_version: 0, kind: 'set_exhaustion', level: 1 });
            await flush();
            const tired = { ...brenna, lock_version: 1, exhaustion_level: 1 };
            client.setQueryData(characterSheetQueryKey('brenna'), tired);
            void writer.submit('status', { lock_version: 1, kind: 'set_exhaustion', level: 2 });
            await respond(409, STALE);
            await respond(200, tired);

            expect(requests).toHaveLength(2);

            expect(writer.getState().failures['status/exhaustion']).toMatchObject({
                reason: 'stale',
            });
        });

        it('still sends a separate change made on the newer sheet', async () => {
            void spendGold(15);
            await flush();
            client.setQueryData(characterSheetQueryKey('brenna'), ringUsedElsewhere());
            void spendGold(5, 1);
            await respond(409, STALE);
            await respond(200, ringUsedElsewhere());

            expect(last().body).toMatchObject({ lock_version: 1, amount: 5 });
        });
    });

    it('shows each coin and each part of the status apart, in the order they were changed', async () => {
        const gold = { lock_version: 0, kind: 'spend', coin: 'gold', amount: 900 } as const;
        const silver = { lock_version: 0, kind: 'gain', coin: 'silver', amount: 3 } as const;
        const ends = { kind: 'by_hand', rounds: null } as const;
        const statuses = {
            'status/inspiration': { kind: 'set_inspiration', inspiration: true },
            'status/exhaustion': { kind: 'set_exhaustion', level: 1 },
            'status/conditions/poisoned': { kind: 'add_condition', key: 'poisoned', ends },
            'status/conditions/prone': { kind: 'add_condition', key: 'prone', ends },
            'status/custom_condition': { kind: 'add_custom_condition', name: 'Slowed', ends },
            'status/effects/7': { kind: 'remove_condition', effect_id: '7' },
            'status/effects/8': { kind: 'count_down_round', effect_id: '8' },
        } as const;
        void writer.submit('money', gold);
        void writer.submit('money', silver);
        for (const change of Object.values(statuses)) {
            void writer.submit('status', { lock_version: 0, ...change });
        }
        await flush();

        expect(writer.getState().saving).toEqual({
            'money/gold': gold,
            'money/silver': silver,
            ...Object.fromEntries(
                Object.entries(statuses).map(([target, change]) => [
                    target,
                    { lock_version: 0, ...change },
                ]),
            ),
        });

        await respond(422, { error: { code: 'invalid_input', message: 'Too much.' } });
        await respond(200, { ...brenna, lock_version: 1 });

        expect(Object.keys(writer.getState().failures)).toEqual(['money/gold']);

        expect(Object.keys(writer.getState().saving)).toEqual(Object.keys(statuses));

        writer.dismissFailure('money/silver');

        expect(Object.keys(writer.getState().failures)).toEqual(['money/gold']);
    });

    it('spends the same amount twice when another coin was spent in between', async () => {
        void spendGold(5);
        void writer.submit('money', { lock_version: 0, kind: 'spend', coin: 'silver', amount: 3 });
        void spendGold(5);
        await respond(200, { ...brenna, lock_version: 1 });
        await respond(200, { ...brenna, lock_version: 2 });
        await respond(200, { ...brenna, lock_version: 3 });

        expect(requests.map(({ body }) => body)).toMatchObject([
            { coin: 'gold', amount: 5 },
            { coin: 'silver', amount: 3 },
            { coin: 'gold', amount: 5 },
        ]);
    });

    it('keeps a step of exhaustion on the last one, even with another status change between', async () => {
        void writer.submit('status', { lock_version: 0, kind: 'set_exhaustion', level: 1 });
        void writer.submit('status', {
            lock_version: 0,
            kind: 'set_inspiration',
            inspiration: true,
        });
        await flush();
        const tired = { ...brenna, lock_version: 1, exhaustion_level: 1 };
        client.setQueryData(characterSheetQueryKey('brenna'), tired);
        void writer.submit('status', { lock_version: 1, kind: 'set_exhaustion', level: 2 });
        await respond(409, STALE);
        await respond(200, tired);

        expect(requests).toHaveLength(2);

        expect(writer.getState().failures['status/exhaustion']).toMatchObject({ reason: 'stale' });
    });

    it('sends a repeated confirmation once, and tells both when it is saved', async () => {
        const first = spendGold(15);
        const repeat = spendGold(15);
        const saved = { ...brenna, lock_version: 1 };
        await respond(200, saved);

        await expect(Promise.all([first, repeat])).resolves.toEqual([saved, saved]);

        expect(requests).toHaveLength(1);
    });

    it('ignores a repeat made on the version our own earlier save led to', async () => {
        saveNote('The bridge is out.');
        void spendGold(15, 0);
        const noted = { ...brenna, lock_version: 1, notes: 'The bridge is out.' };
        await respond(200, noted);
        void spendGold(15, 1);
        await respond(200, { ...noted, lock_version: 2 });

        expect(sent().filter(({ path }) => path === 'brenna/money')).toHaveLength(1);
    });

    it('ignores a repeat made before the screen has drawn the saved sheet', async () => {
        const saved = { ...brenna, lock_version: 1 };
        void spendGold(15, 0);
        await respond(200, saved);

        await expect(spendGold(15, 0)).resolves.toEqual(saved);

        expect(requests).toHaveLength(1);

        // Once the new sheet is on screen, the same amount is another spend.
        void spendGold(15, 1);
        await flush();

        expect(last().body).toMatchObject({ lock_version: 1, amount: 15 });
    });

    it('gives each caller the sheet its own change led to, even once a newer one is shown', async () => {
        const first = spendGold(15);
        const repeat = spendGold(15);
        await flush();
        const newer = { ...brenna, lock_version: 2, exhaustion_level: 1 };
        client.setQueryData(characterSheetQueryKey('brenna'), newer);
        const spent = { ...brenna, lock_version: 1 };
        await respond(200, spent);

        await expect(Promise.all([first, repeat, spendGold(15)])).resolves.toEqual([
            spent,
            spent,
            spent,
        ]);

        expect(shown()).toEqual(newer);

        expect(requests).toHaveLength(1);
    });

    it('ignores a repeat of a change that moved past our own save on its way', async () => {
        saveNote('The bridge is out.');
        void spendGold(15, 0);
        const noted = { ...brenna, lock_version: 1, notes: 'The bridge is out.' };
        await respond(200, noted);
        await respond(200, { ...noted, lock_version: 2 });
        // The screen has drawn the saved note, but not the spend.
        void spendGold(15, 1);
        await flush();

        expect(sent().filter(({ path }) => path === 'brenna/money')).toHaveLength(1);
    });

    it('sends a rest again after an earlier one that changed nothing', async () => {
        const rest: RestWrite = { lock_version: 0, length: 'short', hit_dice: [] };
        void writer.submit('rest', rest);
        await respond(200, brenna);
        void writer.submit('rest', rest);
        await flush();

        expect(sent().map(({ path }) => path)).toEqual(['brenna/rest', 'brenna/rest']);
    });

    it('sends every waiting change that adds to the last, instead of only the latest', async () => {
        const status = (inspiration: boolean) =>
            writer.submit('status', { lock_version: 0, kind: 'set_inspiration', inspiration });
        void spendGold(1);
        void spendGold(2);
        void spendGold(3);
        void status(false);
        void writer.submit('status', { lock_version: 0, kind: 'set_exhaustion', level: 1 });
        void status(true);
        for (let version = 1; version <= 6; version += 1) {
            await respond(200, { ...brenna, lock_version: version });
        }

        expect(requests.map(({ body }) => body)).toEqual([
            { lock_version: 0, kind: 'spend', coin: 'gold', amount: 1 },
            { lock_version: 1, kind: 'spend', coin: 'gold', amount: 2 },
            { lock_version: 2, kind: 'spend', coin: 'gold', amount: 3 },
            { lock_version: 3, kind: 'set_inspiration', inspiration: false },
            { lock_version: 4, kind: 'set_exhaustion', level: 1 },
            { lock_version: 5, kind: 'set_inspiration', inspiration: true },
        ]);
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
            saving: { 'status/exhaustion': { lock_version: 0, kind: 'set_exhaustion', level: 1 } },
            failures: {},
            notes: { draft: null, saved: null, conflict: null },
        });

        // The screen that comes back asks for its writer again.
        expect(characterWriter(client, 'brenna').getState()).toMatchObject({
            failures: { 'money/gold': { reason: 'refused' } },
            notes: { draft: 'Only on Brenna' },
        });
    });
});

describe('the character list', () => {
    const searches = [{ sort: 'level' }, { q: 'brenna', sort: 'name' }] as const;
    const hurt = { current: 29, maximum: 44, temporary: 0 };

    /** Answers every list request that is waiting, with Brenna as she is now. */
    async function answerLists(hit_points: CharacterSheet['hit_points']) {
        await flush();
        const lists = requests.filter(({ path }) => path.startsWith('?'));
        for (const list of lists) {
            await list.respond(200, { characters: [{ ...brenna, hit_points }], drafts: [] });
        }
        return lists.map(({ path }) => path);
    }

    /** Brenna's hit points in each cached list. */
    function listed() {
        return searches.map(
            (search) =>
                client.getQueryData<CharacterList>(characterListQueryKey(search))?.characters[0]
                    .hit_points,
        );
    }

    // No screen shows either list, as when the player has moved on to another search.
    beforeEach(async () => {
        searches.forEach((search) => {
            void client.prefetchQuery({
                queryKey: characterListQueryKey(search),
                queryFn: ({ signal }) => fetchCharacterList(search, signal),
            });
        });
        await answerLists(brenna.hit_points);
        requests.length = 0;
    });

    it('is fetched again under every search when hit points change, and not otherwise', async () => {
        void spendGold(15);
        await respond(200, { ...brenna, lock_version: 1 });

        expect(requests).toHaveLength(1);

        void writer.submit('hit_points', { lock_version: 1, kind: 'damage', amount: 7 });
        await respond(200, { ...brenna, lock_version: 2, hit_points: hurt });

        expect(await answerLists(hurt)).toEqual(['?sort=level', '?q=brenna&sort=name']);

        expect(listed()).toEqual([hurt, hurt]);
    });

    it('is fetched again for damage whose reply was lost, once the sheet can be', async () => {
        void writer.submit('hit_points', { lock_version: 0, kind: 'damage', amount: 7 });
        await drop();
        await drop();

        expect(await answerLists(hurt)).toEqual([]);

        // An ordinary refresh finds out first.
        const damaged = { ...brenna, lock_version: 1, hit_points: hurt };
        client.setQueryData(characterSheetQueryKey('brenna'), damaged);
        void setPactSlots(0, 1);
        await respond(200, damaged);
        await respond(200, { ...damaged, lock_version: 2 });
        await answerLists(hurt);

        expect(listed()).toEqual([hurt, hurt]);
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
                'money/gold': {
                    reason: 'refused',
                    error: expect.objectContaining({ message: 'Only 112 gold to spend.' }),
                    body: { lock_version: 0, kind: 'spend', coin: 'gold', amount: 900 },
                },
            },
        });

        expect(shown()).toEqual(brenna);

        expect(requests).toHaveLength(1);

        writer.dismissFailure('money/gold');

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

        expect(writer.getState().failures['money/gold']).toMatchObject({ reason: 'unconfirmed' });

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

        expect(writer.getState().failures['money/gold']).toMatchObject({ reason: 'unconfirmed' });

        expect(requests).toHaveLength(2);
    });

    it('gives up on the fetch after a lost reply too, so later changes are not held up', async () => {
        void spendGold(15);
        await drop();
        await jest.advanceTimersByTimeAsync(15_000);

        expect(writer.getState()).toMatchObject({
            saving: {},
            failures: { 'money/gold': { reason: 'unreachable' } },
        });
    });

    it('fetches the sheet after a conflict, and sends nothing made on the old one', async () => {
        void spendGold(15);
        void setPactSlots(0);
        await respond(409, STALE);
        const newer = { ...brenna, lock_version: 5 };
        await respond(200, newer);

        expect(shown()).toEqual(newer);

        expect(writer.getState().failures).toMatchObject({
            'money/gold': { reason: 'stale' },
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

        expect(writer.getState().failures['money/gold']).toMatchObject({ reason: 'unreachable' });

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

        expect(writer.getState().failures['money/gold']).toMatchObject({ reason: 'stale' });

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

    it('knows that a lost rest was never taken once another change is saved from its version', async () => {
        const mayBeSaved = () => writer.getState().failures.rest?.mayBeSaved;
        void writer.submit('rest', { lock_version: 0, length: 'short', hit_dice: [] });
        await drop();
        await respond(200, brenna);
        void spendGold(1);
        await respond(422, { error: { code: 'invalid', message: 'No.' } });

        expect(mayBeSaved()).toBeUndefined();

        void spendGold(2);
        await respond(200, { ...brenna, lock_version: 1 });

        expect(mayBeSaved()).toBe(false);
    });

    it('leaves a lost rest in doubt when the sheet has moved since', async () => {
        void writer.submit('rest', { lock_version: 0, length: 'short', hit_dice: [] });
        await drop();
        await respond(200, { ...brenna, lock_version: 1 });
        void spendGold(1, 1);
        await respond(200, { ...brenna, lock_version: 2 });

        expect(writer.getState().failures.rest?.mayBeSaved).toBeUndefined();
    });
});

describe('a change to hit points or status that may have been saved', () => {
    const damage = (amount: number, lock_version = 0) =>
        writer.submit('hit_points', { lock_version, kind: 'damage', amount });
    const exhaust = (level: number, lock_version = 0) =>
        writer.submit('status', { lock_version, kind: 'set_exhaustion', level });
    const failure = (target: 'hit_points' | 'status/exhaustion') =>
        writer.getState().failures[target];

    describe.each([
        ['hit points', 'hit_points', (version?: number) => damage(7, version)],
        ['status', 'status/exhaustion', (version?: number) => exhaust(2, version)],
    ] as const)('%s', (_what, target, change) => {
        /** Loses the change, and the fetch after it. */
        async function loseChange() {
            void change();
            await drop();
            await drop();
        }
        /** Another try, which finds a newer sheet and so isn't sent. */
        async function tryAgain() {
            void change();
            await respond(200, { ...brenna, lock_version: 1 });
        }

        it('is still in doubt when another try finds a newer sheet', async () => {
            await loseChange();

            expect(failure(target)).toMatchObject({
                reason: 'unreachable',
                mayBeSaved: true,
                before: brenna,
            });

            await tryAgain();

            expect(sent().filter(({ method }) => method !== 'GET')).toHaveLength(1);

            expect(failure(target)).toMatchObject({
                reason: 'stale',
                error: null,
                mayBeSaved: true,
                before: { lock_version: 0 },
            });
        });

        it('keeps the sheet from before the first try when the next is lost too', async () => {
            await loseChange();
            const newer = { ...brenna, lock_version: 1 };
            client.setQueryData(characterSheetQueryKey('brenna'), newer);
            void change(1);
            await respond(200, newer);
            await drop();
            await respond(200, newer);

            expect(sent().filter(({ method }) => method !== 'GET')).toHaveLength(2);

            expect(failure(target)).toMatchObject({
                reason: 'unconfirmed',
                mayBeSaved: true,
                before: { lock_version: 0 },
            });
        });

        it('is not in doubt once the player has dismissed it', async () => {
            await loseChange();
            writer.dismissFailure(target);
            await tryAgain();

            expect(failure(target)).toMatchObject({ reason: 'stale', mayBeSaved: false });
        });

        it.each([
            ['refused', 422, { error: { code: 'invalid_input', message: 'No' } }],
            ['saved', 200, { lock_version: 1 }],
        ])('is not in doubt once another try is %s', async (_outcome, status, reply) => {
            await loseChange();
            void change();
            await respond(200, brenna);
            await respond(status, status === 200 ? { ...brenna, ...reply } : reply);

            expect(failure(target)?.mayBeSaved).toBe(status === 200 ? undefined : false);

            // The next one waits behind a lost spend, and is never sent.
            const version = shown()!.lock_version;
            void spendGold(5, version);
            if (target === 'hit_points') void damage(3, version);
            else void exhaust(4, version);
            await drop();
            await respond(200, { ...brenna, lock_version: 9 });

            expect(failure(target)).toMatchObject({
                reason: 'stale',
                mayBeSaved: false,
                before: { lock_version: version },
            });
        });
    });

    it('says which changes may have been saved, though a later one failed', async () => {
        void damage(7);
        await drop();
        await drop();
        void damage(3);
        await respond(200, { ...brenna, lock_version: 1 });

        expect(failure('hit_points')).toMatchObject({
            body: { amount: 3 },
            lost: [{ amount: 7 }],
        });
    });

    it('lists each lost change once, oldest first, until one is saved', async () => {
        for (const amount of [7, 5, 7]) {
            void damage(amount);
            await drop();
            await respond(200, brenna);
        }

        expect(failure('hit_points')?.lost).toMatchObject([{ amount: 7 }, { amount: 5 }]);

        void damage(5);
        void damage(2);
        await respond(200, { ...brenna, lock_version: 1 });
        await respond(422, { error: { code: 'invalid_input', message: 'No' } });

        expect(failure('hit_points')).toMatchObject({ mayBeSaved: false, lost: [] });
    });

    it('takes back what it listed when a change that was waiting is saved', async () => {
        void damage(7);
        void damage(5);
        await drop();
        await respond(200, brenna);

        expect(failure('hit_points')?.lost).toMatchObject([{ amount: 7 }]);

        await respond(200, { ...brenna, lock_version: 1 });

        expect(failure('hit_points')).toMatchObject({ mayBeSaved: false, lost: [] });
    });

    it('leaves later damage in doubt too, but not a different step of exhaustion', async () => {
        void damage(7);
        void damage(5);
        await drop();
        await respond(200, { ...brenna, lock_version: 1 });

        expect(failure('hit_points')).toMatchObject({ body: { amount: 5 }, mayBeSaved: true });

        void exhaust(2, 1);
        void exhaust(3, 1);
        await drop();
        await respond(200, { ...brenna, lock_version: 2 });

        expect(failure('status/exhaustion')).toMatchObject({
            body: { level: 3 },
            mayBeSaved: false,
        });
    });

    it('leaves damage that was already waiting in doubt, even once it is dismissed', async () => {
        void damage(7);
        void damage(5);
        await drop();
        await drop();
        writer.dismissFailure('hit_points');
        await respond(200, { ...brenna, lock_version: 1 });

        expect(failure('hit_points')).toMatchObject({ body: { amount: 5 }, mayBeSaved: true });
    });

    it('was surely not saved when the next one is, which settles status altogether', async () => {
        void damage(7);
        void damage(5);
        await drop();
        await respond(200, brenna);
        await respond(200, { ...brenna, lock_version: 1 });

        expect(failure('hit_points')).toMatchObject({ body: { amount: 7 }, mayBeSaved: false });

        void exhaust(2, 1);
        void exhaust(3, 1);
        await drop();
        await respond(200, { ...brenna, lock_version: 1 });
        await respond(200, { ...brenna, lock_version: 2 });

        expect(failure('status/exhaustion')).toBeUndefined();
    });

    it("keeps a custom condition's failure when the next one is saved", async () => {
        const add = (name: string) =>
            writer.submit('status', {
                lock_version: 0,
                kind: 'add_custom_condition',
                name,
                ends: { kind: 'by_hand', rounds: null },
            });
        void add('Slowed');
        void add('Cursed');
        await respond(422, { error: { code: 'invalid_input', message: 'No' } });
        await respond(200, { ...brenna, lock_version: 1 });

        expect(writer.getState().failures['status/custom_condition']).toMatchObject({
            body: { name: 'Slowed' },
        });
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
            notes: { draft: 'First, then more', saved: null },
        });

        expect(last().body).toEqual({ lock_version: 1, notes: 'First, then more' });

        await respond(200, withNote('First, then more', 2));

        expect(writer.getState()).toEqual({
            saving: {},
            failures: {},
            notes: { draft: null, saved: { text: 'First, then more' }, conflict: null },
        });

        writer.editNotes('Typing again');

        expect(writer.getState().notes).toMatchObject({ draft: 'Typing again', saved: null });
    });

    it('clears the note, and sends nothing when there was none', async () => {
        saveNote('');
        await flush();

        expect(last().body).toEqual({ lock_version: 0, notes: null });

        await respond(200, withNote(null, 1));
        saveNote('');
        await flush();

        expect(writer.getState().notes).toMatchObject({ draft: null, saved: { text: null } });

        expect(requests).toHaveLength(1);
    });

    it('keeps the draft when a save fails, for another try', async () => {
        saveNote('Precious');
        await drop();
        await respond(200, brenna);

        expect(writer.getState()).toMatchObject({
            failures: { notes: { reason: 'unconfirmed' } },
            notes: { draft: 'Precious', saved: null },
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
            notes: { draft: null, saved: { text: 'Mine' }, conflict: null },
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

        expect(writer.getState().notes).toEqual({
            draft: null,
            saved: { text: 'Same' },
            conflict: null,
        });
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
            notes: { draft: 'First, then more', saved: null, conflict: null },
        });
    });

    it.each([
        ['409', () => respond(409, STALE)],
        [
            '409, with no connection straight after',
            async () => {
                await respond(409, STALE);
                await drop();
                writer.saveNotes();
            },
        ],
    ])('does not take a clear on another device for its own after a %s', async (_name, refuse) => {
        saveNote('');
        await flush();
        writer.editNotes('A replacement');
        await refuse();
        await respond(200, withNote(null, 1));

        expect(writer.getState().notes).toEqual({
            draft: 'A replacement',
            saved: null,
            conflict: { saved: null },
        });

        expect(sent().filter(({ method }) => method === 'PATCH')).toHaveLength(1);
    });

    it.each([
        ['its own lost reply', () => saveNote('Mine')],
        [
            "a counter's lost reply",
            () => {
                void setPactSlots(0);
                writer.editNotes('Mine');
            },
        ],
    ])('asks as soon as the refresh after %s finds another note', async (_name, change) => {
        change();
        await drop();
        await respond(200, withNote('Theirs', 1));

        expect(writer.getState().notes).toEqual({
            draft: 'Mine',
            saved: null,
            conflict: { saved: 'Theirs' },
        });

        expect(writer.getState().failures.notes).toBeUndefined();

        expect(requests).toHaveLength(2);
    });

    it('asks before saving over a note that an ordinary refresh brought', async () => {
        writer.editNotes('Mine');
        client.setQueryData(characterSheetQueryKey('brenna'), withNote('Theirs', 1));
        writer.saveNotes();
        await flush();

        expect(writer.getState().notes.conflict).toEqual({ saved: 'Theirs' });

        expect(requests).toHaveLength(0);
    });

    it('does not call an earlier draft failed when the refresh finds the latest one saved', async () => {
        saveNote('Mine');
        await flush();
        writer.editNotes('');
        await drop();
        await respond(200, withNote(null, 1));

        expect(writer.getState()).toEqual({
            saving: {},
            failures: {},
            notes: { draft: null, saved: { text: null }, conflict: null },
        });
    });

    it('clears a failed save once any refresh finds the note there', async () => {
        saveNote('Mine');
        await drop();
        await drop();

        expect(writer.getState().failures.notes).toMatchObject({ reason: 'unreachable' });

        void setPactSlots(0, 1);
        await respond(200, withNote('Mine', 1));

        expect(writer.getState()).toMatchObject({
            failures: {},
            notes: { draft: null, saved: { text: 'Mine' } },
        });

        expect(writer.getState().failures.notes).toBeUndefined();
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

    it('sends nothing for a waiting save once a refresh finds that text there', async () => {
        client.setQueryData(characterSheetQueryKey('brenna'), withNote('Mine', 0));
        void setPactSlots(0);
        void writer.submit(RING, { lock_version: 0, current: 2 });
        saveNote('Mine');
        await drop();
        await respond(200, withNote('Mine', 0));
        writer.editNotes('Half-typed');
        await respond(200, withNote('Mine', 1));

        expect(last().path).toBe('brenna/resources/brenna-res-ring');

        expect(writer.getState().notes.draft).toBe('Half-typed');
    });

    it('asks when another note is already there as its own save is confirmed', async () => {
        saveNote('Mine');
        await flush();
        // An ordinary refresh finishes first, with a note that replaced ours.
        client.setQueryData(characterSheetQueryKey('brenna'), withNote('Theirs', 2));
        await respond(200, withNote('Mine', 1));

        expect(writer.getState()).toEqual({
            saving: {},
            failures: {},
            notes: { draft: 'Mine', saved: null, conflict: { saved: 'Theirs' } },
        });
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
                saved: null,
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

            expect(writer.getState().notes).toEqual({ draft: null, saved: null, conflict: null });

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
                saved: null,
                conflict: { saved: 'Theirs again' },
            });

            writer.overwriteSavedNote();
            await respond(200, withNote('Mine', 3));

            expect(writer.getState().notes).toEqual({
                draft: null,
                saved: { text: 'Mine' },
                conflict: null,
            });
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

        // The counter is still being saved, but the note isn't.
        expect(writer.getState().notes.conflict).toEqual({ saved: 'Theirs' });

        expect(Object.keys(writer.getState().saving)).toEqual([PACT]);

        writer.keepSavedNote();
        writer.editNotes('Half-typed');
        await flush();

        expect(last().path).toBe('brenna/resources/brenna-res-pact');

        await respond(200, withNote('Theirs', 2));

        // The new text waits until it's asked to be saved.
        expect(requests).toHaveLength(3);

        expect(writer.getState().notes).toEqual({
            draft: 'Half-typed',
            saved: null,
            conflict: null,
        });
    });
});
