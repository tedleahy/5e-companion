import { act, fireEvent, screen, within } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { HitDiceSpend, RestPreview, ShortRestPreview } from '@/api/character-sheet-writes';
import { characterSheetQueryKey } from '@/api/characters';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import {
    applyChanges,
    loadSheetFixture,
    loadWriteExamples,
    type SheetChanges,
    type SheetFixtureName,
} from '@/test-utils/sheet-fixtures';
import { texts } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from '../..';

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

/** A golden sheet with some changes, as the shared examples write them, at a version. */
export function sheetWith(
    name: SheetFixtureName,
    changes: SheetChanges = {},
    lock_version = 0,
): CharacterSheet {
    return { ...applyChanges(loadSheetFixture(name), changes), lock_version };
}

/** The shared example with this name, which Rails answers as it says. */
export const example = (name: string) =>
    loadWriteExamples('rest').find((one) => one.name === name)!;

export const STAGED = 'a staged roll of 6 and 5 heals to the maximum';
export const ESTIMATE = 'a short rest can be previewed on an estimate but not taken on one';
export const DEFAULT_SPLIT = 'the default split restores the largest dice first';
export const OTHER_SPLIT = 'the player can split the recovery another way';
export const EXHAUSTED = 'an exhausted character is asked about food and drink';
export const FED = 'food and drink lower exhaustion, and Hex ends on a long rest';
export const ALARRA_LONG = 'a long rest restores hit points, slots and spent hit dice';
/** What Vesper's sheet has before either split. */
export const BOTH_SPENT = { resources: { 'vesper-res-rogue-hit-dice': { current: 0 } } };

/** An example's preview, as Rails would work it out from a sheet at this version. */
export const previewOf = (name: string, lock_version = 0): RestPreview => ({
    ...example(name).preview!,
    lock_version,
});

/** Brenna's short rest without hit dice. */
export function withoutDice(lock_version = 0): ShortRestPreview {
    const estimate = previewOf(ESTIMATE, lock_version) as ShortRestPreview;
    return {
        ...estimate,
        changes: estimate.changes.filter(({ kind }) => kind === 'resource'),
        needs: [],
        spending: { ...estimate.spending, spends: [] },
    };
}

/**
 * A short rest's preview with some spends, whose healing isn't worked out. The rows are the estimate's.
 *
 * @param hit_dice - The spends, as the app sent them. Any without a roll count as estimates.
 * @param pools - Brenna's pool by default.
 */
export function previewSpending(
    hit_dice: HitDiceSpend[],
    pools = withoutDice().spending.pools,
    lock_version = 0,
): ShortRestPreview {
    const spends = hit_dice.map(({ resource_id, count, faces, total }) => {
        const estimated = faces === null && total === null;
        const modifier = count * pools.find((one) => one.resource_id === resource_id)!.modifier;
        const dice = faces?.reduce((sum, face) => sum + face, 0) ?? total ?? 0;
        return { resource_id, count, modifier, healing: dice + modifier, estimated };
    });
    return {
        ...(previewOf(ESTIMATE, lock_version) as ShortRestPreview),
        needs: spends.some(({ estimated }) => estimated) ? ['hit_dice_rolls'] : [],
        spending: { pools, spends },
    };
}

/** Shows a sheet that has loaded, and opens Rest from the plate. */
export async function openRest(sheet = sheetWith('brenna'), width = 820) {
    await setWindow({ width, height: 900, fontScale: 1 });
    const client = createTestQueryClient();
    const queryKey = characterSheetQueryKey(sheet.id);
    client.setQueryDefaults(queryKey, { staleTime: Infinity, gcTime: Infinity });
    client.setQueryData(queryKey, sheet);
    const view = await renderWithQuery(<CharacterSheetScreen id={sheet.id} />, client);
    await fireEvent.press(screen.getByRole('button', { name: 'Rest' }));
    /** Brings a newer sheet, as a refresh does. */
    const refresh = (newer: CharacterSheet) =>
        act(async () => {
            client.setQueryData(queryKey, newer);
            await jest.advanceTimersByTimeAsync(0);
        });
    return { ...view, client, refresh };
}

/** Opens Rest on Long rest, once Rails has answered `name`'s preview. */
export async function openLongRest(name: string, width?: number) {
    const view = await openRest(example(name).before, width);
    await choose('Long rest');
    await reply(previewOf(name));
    return view;
}

const findDialog = (name: string) =>
    screen.queryAllByLabelText(name).find(({ props }) => props.role === 'dialog');
export const isOpen = () => findDialog('Rest') !== undefined;
/** What's in the open pad. The button that opened it has the same name. */
export const inPad = () => within(findDialog('Rest')!);
export const isRolling = () => findDialog('Spend hit dice') !== undefined;
/** What's in the roll that's open over Rest. */
export const inRoll = () => within(findDialog('Spend hit dice')!);
/** Presses a button in the open roll. */
export const pressRoll = async (name: string | RegExp) =>
    fireEvent.press(inRoll().getByRole('button', { name }));
/** Makes the app's next dice land on these faces, all with this many sides. */
export function rollNext(sides: number, ...faces: number[]) {
    const random = jest.spyOn(Math, 'random');
    for (const face of faces) random.mockReturnValueOnce((face - 1) / sides);
}
export const button = (name: string | RegExp) => inPad().getByRole('button', { name });
export const press = async (name: string | RegExp) => fireEvent.press(button(name));
export const choose = async (name: string) => fireEvent.press(inPad().getByRole('tab', { name }));
export const pick = async (name: string | RegExp) =>
    fireEvent.press(inPad().getByRole('radio', { name }));
/** What each warning strip in the pad says. */
export const strips = () =>
    inPad()
        .queryAllByTestId('warning-strip')
        .map((strip) => texts(strip).join(''));
/** Every row of What changes, as its texts. */
export const rows = () =>
    inPad()
        .queryAllByTestId('rest-row')
        .map((row) =>
            texts(row)
                // The signs on a stepper's buttons.
                .filter((text) => !['−', '+'].includes(text))
                .join(' | ')
                .replace(' |  →  | ', ' → ')
                .replace(' |  of ', ' of '),
        );

/** The previews asked for so far, oldest first. */
export const previews = () => requests.filter(({ path }) => path.endsWith('/rest/preview'));
/** The rests the player has confirmed so far. */
export const rests = () => requests.filter(({ path }) => path.endsWith('/rest'));
/** The reads of a sheet so far. */
export const reads = () => requests.filter(({ method }) => method === 'GET');

const respond = (request: HeldRequest, status: number, body: object) =>
    act(() => request.respond(status, body));

/** Answers the latest preview. */
export const reply = (preview: RestPreview) => respond(previews().at(-1)!, 200, preview);
export const answer = respond;
/** Answers a request with a refusal. */
export const refuse = (request: HeldRequest, status: number, code: string, message?: string) =>
    respond(request, status, { error: { code, message } });
/** Loses the connection for a request. */
export const drop = (request: HeldRequest) => act(() => request.drop());
