import { act, fireEvent, screen, within } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { texts } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from '..';

/** Every request the app has sent, for the test to answer. */
export let requests: HeldRequest[];

/** Holds the requests of every test in the file. Call it at the top. */
export function holdRequestsInEachTest() {
    beforeEach(() => {
        requests = holdRequests();
    });

    afterEach(() => {
        stopHoldingRequests();
        jest.restoreAllMocks();
    });
}

export type Changes = Omit<Partial<CharacterSheet>, 'hit_points'> & {
    hit_points?: Partial<CharacterSheet['hit_points']>;
};

/** Brenna's sheet with other hit points or anything else, as Rails would send it at a version. */
export function sheetWith(
    { hit_points, ...changes }: Changes = {},
    lock_version = 0,
): CharacterSheet {
    const brenna = loadSheetFixture('brenna');
    return {
        ...brenna,
        ...changes,
        hit_points: { ...brenna.hit_points, ...hit_points },
        lock_version,
    };
}

/** Opens the pad from the plate of a sheet that has loaded, in a window this wide. */
export async function openPad(changes: Changes = {}, width = 820) {
    await setWindow({ width, height: 900, fontScale: 1 });
    const client = createTestQueryClient();
    const queryKey = characterSheetQueryKey('brenna');
    client.setQueryDefaults(queryKey, { staleTime: Infinity, gcTime: Infinity });
    client.setQueryData(queryKey, sheetWith(changes));
    const view = await renderWithQuery(<CharacterSheetScreen id="brenna" />, client);
    await fireEvent.press(vitals());
    return view;
}

export const vitals = () =>
    screen.getByRole('button', {
        name: /hit points/i,
        expanded: false,
        includeHiddenElements: true,
    });
/** The pad, or the reminder in its place. */
export const pad = () => screen.getByLabelText(/^(Hit points|Concentration save)$/);
export const button = (name: string | RegExp) => within(pad()).getByRole('button', { name });
export const press = async (name: string | RegExp) => fireEvent.press(button(name));
export const tab = (name: string) => within(pad()).getByRole('tab', { name });
export const choose = async (name: string) => fireEvent.press(tab(name));
export const field = () => within(pad()).getByLabelText(/ amount$/);
export const type = async (text: string) => fireEvent.changeText(field(), text);
/** A sentence in the pad, which can have bold parts. */
export const note = (text: string) => within(pad()).getByText(text);
/** What each warning strip in the pad says. */
export const strips = () =>
    within(pad())
        .queryAllByTestId('warning-strip')
        .map((strip) => texts(strip).join(''));

export const answer = (index: number, status: number, body: object) =>
    act(() => requests[index].respond(status, body));

/** Loses the connection for a request. */
export const drop = (index: number) => act(() => requests[index].drop());

/** Takes 7 damage from 31 and 5 temporary, which Rails saves. */
export async function take7() {
    await type('7');
    await press('Apply 7 damage');
    await answer(0, 200, sheetWith({ hit_points: { current: 29, temporary: 0 } }, 1));
}
