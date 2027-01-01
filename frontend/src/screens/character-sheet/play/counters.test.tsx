import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { useCharacterSheet } from '@/hooks/use-character-sheet';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture, type SheetFixtureName } from '@/test-utils/sheet-fixtures';
import { blocks, texts } from '@/test-utils/sheet-queries';
import { mockWebPage, type WebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import { SpellsTab } from '../spells';
import { PlayTab } from './index';

/** Every request the app has sent, for the test to answer. */
let requests: HeldRequest[];
let page: WebPage | undefined;

beforeEach(async () => {
    requests = holdRequests();
    await setWindow({ width: 1440, fontScale: 1 });
});

afterEach(() => {
    page?.restore();
    page = undefined;
    stopHoldingRequests();
    jest.restoreAllMocks();
});

const RING = 'Ring of spell storing';
const NOT_SAVED_SPENT = "That slot wasn't saved as spent. 1 of 2 is still left.";
/** The ring's strip once another device has changed its count to 1. */
const MAY_INCLUDE_IT =
    'That use may already be saved as spent. 1 of 5 is left now, which may include it.Dismiss';

type OpenTabs = { id: string; tabs: ('play' | 'spells')[] };

function Tabs({ id, tabs }: OpenTabs) {
    const { data } = useCharacterSheet(id);
    if (!data) return null;
    return (
        <>
            {tabs.includes('play') && <PlayTab sheet={data} />}
            {tabs.includes('spells') && <SpellsTab sheet={data} />}
        </>
    );
}

/** Opens tabs of a fixture's sheet, which is never fetched unless a save fails. */
async function open(name: SheetFixtureName, tabs: OpenTabs['tabs'] = ['play', 'spells']) {
    const client = createTestQueryClient();
    client.setQueryDefaults(characterSheetQueryKey(name), {
        staleTime: Infinity,
        gcTime: Infinity,
    });
    client.setQueryData(characterSheetQueryKey(name), loadSheetFixture(name));
    const view = await renderWithQuery(<Tabs id={name} tabs={tabs} />, client);
    return {
        client,
        show: (next: OpenTabs['tabs']) => view.rerender(<Tabs id={name} tabs={next} />),
    };
}

/** A fixture's sheet with other counts by resource name, as Rails would send it at a version. */
function sheetWith(
    name: SheetFixtureName,
    counts: Record<string, number>,
    lock_version = 0,
): CharacterSheet {
    const sheet = loadSheetFixture(name);
    const resources = sheet.resources.map((resource) => ({
        ...resource,
        current: counts[resource.name] ?? resource.current,
    }));
    return { ...sheet, lock_version, resources };
}

const counter = (name: string) =>
    screen.getByRole(Platform.OS === 'web' ? 'spinbutton' : 'adjustable', { name });
const uses = (name: string) => counter(name).props['aria-valuetext'];
/** The text of each strip that a screen reader hears. */
const alerts = () =>
    screen
        .queryAllByTestId('warning-strip')
        .filter(({ parent }) => parent?.props.role === 'alert')
        .map((strip) => texts(strip).join(''));
const strips = () => screen.queryAllByTestId('warning-strip').map((strip) => texts(strip).join(''));

/** Taps one box of a row, counted from 0. */
async function tap(name: string, index = 0) {
    const pip = within(counter(name)).getAllByTestId('pip', { includeHiddenElements: true })[index];
    const event = { nativeEvent: { pageX: 0, pageY: 0 } };
    await fireEvent(pip, 'responderGrant', event);
    await fireEvent(pip, 'responderRelease', event);
}

const answer = (status: number, body: object) =>
    act(() => requests[requests.length - 1].respond(status, body));
const lose = () => act(() => requests[requests.length - 1].drop());

/** Has a save fail, and the refresh after it bring a sheet. */
async function fail(sheet: CharacterSheet, status = 500) {
    await answer(status, { error: { code: 'error' } });
    await answer(200, sheet);
}

/** Has an ordinary refresh bring Brenna with counts that another device changed. */
const refresh = (client: QueryClient, counts: Record<string, number>) =>
    act(() => {
        client.setQueryData(characterSheetQueryKey('brenna'), sheetWith('brenna', counts, 1));
    });

/** What each save so far asked for. */
const saves = () =>
    requests.filter(({ method }) => method === 'PATCH').map(({ path, body }) => [path, body]);

describe('a count', () => {
    it('changes at once in both columns, whichever it was changed in', async () => {
        await open('brenna');
        await tap('Pact magic');
        await tap('One casting');

        expect([uses('Pact magic'), uses('Two slots')]).toEqual(['0 of 2 left', '0 of 2 left']);

        expect([uses('Magic initiate'), uses('One casting')]).toEqual([
            '0 of 1 left',
            '0 of 1 left',
        ]);

        expect(screen.getByText('Eight known, one slot left')).toBeOnTheScreen();

        const saved = sheetWith('brenna', { 'Pact magic': 0 }, 1);
        const actions = saved.actions.map((action) =>
            action.name === 'Cast a spell'
                ? { ...action, summary: 'Eight known, zero slots left' }
                : action,
        );
        await answer(200, { ...saved, actions });

        expect(screen.getByText('Eight known, zero slots left')).toBeOnTheScreen();

        expect(saves()).toEqual([
            ['brenna/resources/brenna-res-pact', { lock_version: 0, current: 0 }],
            ['brenna/resources/brenna-res-magic-initiate', { lock_version: 1, current: 0 }],
        ]);
    });

    it('counts every rapid tap', async () => {
        await open('brenna');
        await tap(RING);
        await tap(RING);
        await tap(RING, 4);
        await tap(RING);

        expect(uses(RING)).toBe('1 of 5 left');

        await answer(200, sheetWith('brenna', { [RING]: 2 }, 1));

        expect(uses(RING)).toBe('1 of 5 left');

        await answer(200, sheetWith('brenna', { [RING]: 1 }, 2));

        expect(uses(RING)).toBe('1 of 5 left');

        expect(saves().map(([, body]) => body)).toEqual([
            { lock_version: 0, current: 2 },
            { lock_version: 1, current: 1 },
        ]);
    });

    it("changes one of Alarra's levels, with its heading and the phone's Spells tab", async () => {
        const { show } = await open('alarra');
        await tap('3rd-level slots');

        expect(uses('3rd-level slots')).toBe('1 of 3 left');

        expect(uses('2nd-level slots')).toBe('3 of 3 left');

        expect(blocks()['3rd level'][0]).toBe('1 slot left');

        expect(blocks()['2nd level'][0]).toBe('3 slots left');

        await setWindow({ width: 390 });
        await show(['spells']);

        expect(uses('3rd-level slots')).toBe('1 of 3 left');

        expect(screen.getByText('1 of 3 left')).toBeOnTheScreen();

        await tap('3rd-level slots', 2);
        await show(['play']);

        expect(uses('3rd-level slots')).toBe('2 of 3 left');

        await answer(200, sheetWith('alarra', { '3rd-level slots': 1 }, 1));

        const third = loadSheetFixture('alarra').resources.find(
            ({ slot_level }) => slot_level === 3,
        )!;

        expect(saves()).toEqual([
            [`alarra/resources/${third.id}`, { lock_version: 0, current: 1 }],
            [`alarra/resources/${third.id}`, { lock_version: 1, current: 2 }],
        ]);
    });
});

describe('a count that is not saved', () => {
    it('goes back, says why in its row in Play, and is spent again by Try again', async () => {
        await open('brenna');
        await tap('Pact magic');
        await fail(loadSheetFixture('brenna'));

        expect(uses('Pact magic')).toBe('1 of 2 left');

        const [row] = screen.getAllByTestId('resource-row');
        expect(within(row).getByTestId('warning-strip')).toBeOnTheScreen();

        expect(strips()).toEqual([`${NOT_SAVED_SPENT}Try again`]);

        expect(alerts()).toEqual(strips());

        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

        expect(uses('Pact magic')).toBe('0 of 2 left');

        expect(strips()).toEqual([]);

        await fail(loadSheetFixture('brenna'));

        expect(strips()).toEqual([`${NOT_SAVED_SPENT}Try again`]);

        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
        await answer(200, sheetWith('brenna', { 'Pact magic': 0 }, 1));

        expect(strips()).toEqual([]);

        expect(uses('Pact magic')).toBe('0 of 2 left');
    });

    it('says why on the casting card too when it was spent there, but is heard once', async () => {
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        announce.mockClear();
        await open('brenna');
        await tap('Two slots');
        await fail(loadSheetFixture('brenna'));

        const [card] = screen.getAllByTestId('casting-card');
        expect(within(card).getByTestId('warning-strip')).toHaveTextContent(
            `${NOT_SAVED_SPENT}Try again`,
        );

        expect(strips()).toHaveLength(2);

        expect(alerts()).toHaveLength(1);

        expect(announce.mock.calls).toEqual([[NOT_SAVED_SPENT]]);
    });

    it('stays off the casting card when the change was made in Play, whatever the card did before', async () => {
        await open('brenna');
        await tap('Two slots');
        await answer(200, sheetWith('brenna', { 'Pact magic': 0 }, 1));
        await tap('Pact magic');
        await fail(sheetWith('brenna', { 'Pact magic': 0 }, 1));

        const [card] = screen.getAllByTestId('casting-card');
        expect(within(card).queryByTestId('warning-strip')).toBeNull();

        expect(strips()).toHaveLength(1);
    });

    it('says why on a phone in whichever tab is open, and is heard there', async () => {
        await setWindow({ width: 390 });
        const { show } = await open('brenna', ['play']);
        await tap('Pact magic');
        await fail(loadSheetFixture('brenna'));
        await show(['spells']);

        expect(alerts()).toEqual([`${NOT_SAVED_SPENT}Try again`]);
    });

    it('is under the slot grid, naming its level', async () => {
        await open('alarra');
        await tap('1st-level slots');
        await fail(loadSheetFixture('alarra'));

        const [cells, strip] = within(screen.getByTestId('slot-grid'))
            .getAllByTestId(/^(slot-level|warning-strip)$/)
            .slice(-2);

        expect(cells).toHaveProp('testID', 'slot-level');

        expect(strip).toHaveTextContent(
            "That 1st-level slot wasn't saved as spent. 3 of 4 are still left.Try again",
        );
    });

    it('goes back without a maximum when that is unknown', async () => {
        const { client } = await open('brenna');
        const { resources, ...sheet } = loadSheetFixture('brenna');
        const unknown = {
            ...sheet,
            resources: resources.map((resource) =>
                resource.name === RING ? { ...resource, maximum: null } : resource,
            ),
        };
        await act(() => client.setQueryData(characterSheetQueryKey('brenna'), unknown));
        await fireEvent.press(screen.getByRole('button', { name: `Spend 1 from ${RING}` }));

        expect(screen.getByLabelText('2 left, maximum unknown')).toBeOnTheScreen();

        await fail(unknown);

        expect(screen.getByLabelText('3 left, maximum unknown')).toBeOnTheScreen();

        expect(strips()).toEqual(["That use wasn't saved as spent. 3 are still left.Try again"]);
    });

    it('has words for restoring, for several uses, and for each kind of them', async () => {
        await open('brenna');
        await tap(RING, 4);
        await fail(loadSheetFixture('brenna'));

        expect(strips()).toEqual([
            "That use wasn't saved as restored. 3 of 5 are still left.Try again",
        ]);

        await tap('Hit dice');
        await tap('Hit dice');
        await fail(loadSheetFixture('brenna'));
        await fail(loadSheetFixture('brenna'));

        expect(strips()[0]).toBe(
            "Those two hit dice weren't saved as spent. 4 of 6 are still left.Try again",
        );
    });

    it('counts on from what another device left after a refusal, and never undoes it', async () => {
        const { client } = await open('brenna');
        await tap(RING);
        await answer(401, { error: { code: 'unauthorized', message: 'No token.' } });
        await refresh(client, { [RING]: 1 });

        expect(strips()).toEqual([
            "That use wasn't saved as spent. You're not signed in. 1 of 5 is left now.Try again",
        ]);

        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

        expect(saves().at(-1)).toEqual([
            'brenna/resources/brenna-res-ring',
            { lock_version: 1, current: 0 },
        ]);
    });

    it('can only be dismissed after a refusal once another device has spent the last use', async () => {
        const { client } = await open('brenna');
        await tap(RING);
        await answer(401, { error: { code: 'unauthorized', message: 'No token.' } });
        await refresh(client, { [RING]: 0 });

        expect(strips()).toEqual([
            "That use wasn't saved as spent. You're not signed in. 0 of 5 are left now.Dismiss",
        ]);
    });

    it('is never spent twice when a lost reply is followed by a change from another device', async () => {
        await open('brenna');
        await tap(RING);
        await lose();
        await lose();
        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
        // Rails had saved the 2, and then a tablet spent one more.
        await answer(200, sheetWith('brenna', { [RING]: 1 }, 2));

        expect(uses(RING)).toBe('1 of 5 left');

        expect(strips()).toEqual([MAY_INCLUDE_IT]);

        await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));

        expect(strips()).toEqual([]);

        expect(saves()).toHaveLength(1);
    });

    it('leaves no doubt over a fresh tap once it is dismissed', async () => {
        const { client } = await open('brenna');
        await tap(RING);
        await lose();
        await lose();
        await refresh(client, { [RING]: 1 });
        await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
        await tap(RING);
        // A tablet restored one in the meantime, so this tap is never sent.
        await answer(200, sheetWith('brenna', { [RING]: 2 }, 2));

        expect(saves()).toHaveLength(1);

        expect(strips()).toEqual([
            "That use wasn't saved as spent. The sheet had just changed. 2 of 5 are left now.Try again",
        ]);
    });

    it('is still in doubt when dismissed while a later tap waits', async () => {
        const { client } = await open('brenna');
        await tap(RING);
        await tap(RING);
        await lose();
        await lose();
        await refresh(client, { [RING]: 4 });
        await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
        // The second tap counted on from the first, which Rails may have saved.
        await answer(200, sheetWith('brenna', { [RING]: 4 }, 1));

        expect(strips()).toEqual([
            'Those two uses may already be saved as spent. 4 of 5 are left now, which may include them.Dismiss',
        ]);
    });

    it('stops offering another try once an ordinary refresh moves the count', async () => {
        const { client } = await open('brenna');
        await tap(RING);
        await lose();
        await lose();
        await refresh(client, { [RING]: 1 });

        expect(strips()).toEqual([MAY_INCLUDE_IT]);
    });

    it.each([409, 500])('may be in a count that has moved after a %i', async (status) => {
        await open('brenna');
        await tap(RING);
        await fail(sheetWith('brenna', { [RING]: 1 }, 2), status);

        expect(strips()).toEqual([MAY_INCLUDE_IT]);
    });

    it.each([
        ['on its own', false],
        ['after an earlier one that failed', true],
    ])('can be made again when it was never sent, %s', async (_, failedBefore) => {
        await open('brenna');
        if (failedBefore) {
            await tap(RING);
            await fail(loadSheetFixture('brenna'));
        }
        await tap('Pact magic');
        await tap(RING);
        const sent = saves().length;
        // The conflict over Pact magic brings a sheet on which another device has used the ring.
        await fail(sheetWith('brenna', { [RING]: 1 }, 1), 409);

        expect(saves()).toHaveLength(sent);

        expect(strips()).toContain(
            "That use wasn't saved as spent. The sheet had just changed. 1 of 5 is left now.Try again",
        );

        await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[1]);

        expect(saves().at(-1)).toEqual([
            'brenna/resources/brenna-res-ring',
            { lock_version: 1, current: 0 },
        ]);
    });

    it('is surely not saved when the app went offline before its turn', async () => {
        await open('brenna');
        await tap('Pact magic');
        await tap(RING);
        await lose();
        await lose();
        await lose();

        expect(strips()).toEqual([
            "That slot may not be saved as spent. The app couldn't check.Try again",
            "That use wasn't saved as spent. 3 of 5 are still left.Try again",
        ]);
    });

    it('may be in a count that has moved after several taps', async () => {
        await open('brenna');
        await tap('Hit dice');
        await tap('Hit dice');
        await fail(sheetWith('brenna', { 'Hit dice': 1 }, 2), 409);

        expect(strips()).toEqual([
            'Those two hit dice may already be saved as spent. 1 of 6 is left now, which may include them.Dismiss',
        ]);
    });

    it('is taken as saved when a conflict brings the count that was asked for', async () => {
        await open('brenna');
        await tap('Pact magic');
        await fail(sheetWith('brenna', { 'Pact magic': 0 }, 1), 409);

        expect(uses('Pact magic')).toBe('0 of 2 left');

        expect(strips()).toEqual([]);
    });

    it('is surely not saved when a conflict leaves the count as it was', async () => {
        await open('brenna');
        await tap('Pact magic');
        await fail(sheetWith('brenna', {}, 1), 409);

        expect(strips()).toEqual([
            "That slot wasn't saved as spent. The sheet had just changed. 1 of 2 is still left.Try again",
        ]);
    });

    it('says so when the app could not check, and finds a save whose reply was lost', async () => {
        await open('brenna');
        await tap('Pact magic');
        await lose();
        await lose();

        expect(strips()).toEqual([
            "That slot may not be saved as spent. The app couldn't check.Try again",
        ]);

        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
        await answer(200, sheetWith('brenna', { 'Pact magic': 0 }, 1));

        expect(strips()).toEqual([]);

        expect(uses('Pact magic')).toBe('0 of 2 left');

        expect(saves()).toHaveLength(1);
    });

    it('says nothing about a use that was put back before the save failed', async () => {
        await open('brenna');
        await tap('Pact magic');
        await tap('Pact magic');
        await fail(loadSheetFixture('brenna'));
        await fail(loadSheetFixture('brenna'));

        expect(strips()).toEqual([]);
    });

    it.each([
        [401, "You're not signed in. 1 of 2 is still left."],
        [422, 'No example of this. 1 of 2 is still left.'],
    ])('gives the reason for a %i', async (status, reason) => {
        await open('brenna');
        await tap('Pact magic');
        await answer(status, { error: { code: 'refused', message: 'No example of this.' } });

        expect(strips()).toEqual([`That slot wasn't saved as spent. ${reason}Try again`]);
    });

    it('gives keyboard focus to its counter when the button goes', async () => {
        page = mockWebPage();
        await open('alarra');
        await tap('Channel divinity');
        await fail(loadSheetFixture('alarra'));
        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

        expect(page.focusedAttribute('aria-label')).toBe('Channel divinity');

        await answer(200, sheetWith('alarra', { 'Channel divinity': 0 }, 1));
        await tap('2nd-level slots');
        await fail(sheetWith('alarra', { 'Channel divinity': 0 }, 1));
        await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

        expect(page.focusedAttribute('aria-label')).toBe('2nd-level slots');
    });

    it('can only be dismissed, with focus to its counter, when a refused restore has no room', async () => {
        page = mockWebPage();
        const { client } = await open('brenna');
        await tap(RING, 4);
        await answer(401, { error: { code: 'unauthorized', message: 'No token.' } });
        await refresh(client, { [RING]: 5 });

        expect(strips()).toEqual([
            "That use wasn't saved as restored. You're not signed in. 5 of 5 are left now.Dismiss",
        ]);

        await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));

        expect(strips()).toEqual([]);

        expect(uses(RING)).toBe('5 of 5 left');

        expect(saves()).toHaveLength(1);

        expect(page.focusedAttribute('aria-label')).toBe(RING);
    });
});
