import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, TextInput } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { activeCondition } from '@/test-utils/active-condition';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { texts } from '@/test-utils/sheet-queries';
import { mockWebPage } from '@/test-utils/web-page';

import {
    addCondition,
    ending,
    focus,
    focusedProps,
    nameField,
    openCustom,
    openStatus,
    reopen,
    rounds,
    sheetWith,
    status,
    textOf,
} from './test-helpers';

/** Every request the app has sent, for the test to answer. */
let requests: HeldRequest[];

beforeEach(() => {
    requests = holdRequests();
});

afterEach(() => {
    stopHoldingRequests();
    jest.restoreAllMocks();
});

const POISONED = activeCondition('poisoned', 'Poisoned');
const PRONE = activeCondition('prone', 'Prone');
const withRounds = (count: number) => ending(POISONED, rounds(count));
const press = async (name: string | RegExp) =>
    fireEvent.press(status().getByRole('button', { name }));
/** What the strips say. Found by test id, because a query by role never finds a plain View. */
const failures = () =>
    screen
        .queryAllByTestId('warning-strip')
        .filter(({ parent }) => parent?.props.role === 'alert')
        .map((strip) => texts(strip).join('').replace(/\s+/g, ' '));

/** How a request fails, with the sheet that's fetched afterwards. */
type Reply = 'refused' | 'stale' | 'dropped';
const REFUSAL = 'That condition has already ended.';

async function fail(index: number, reply: Reply, now?: CharacterSheet) {
    await act(async () => {
        if (reply === 'dropped') return requests[index].drop();
        const [code, body] =
            reply === 'stale'
                ? ([409, { error: { code: 'stale_version', message: 'Stale' } }] as const)
                : ([422, { error: { code: 'invalid_input', message: REFUSAL } }] as const);
        await requests[index].respond(code, body);
    });
    if (now) await act(async () => requests.at(-1)!.respond(200, now));
}

/** Brings a newer sheet that has nothing to do with a change. */
const refresh = async (client: QueryClient, now: CharacterSheet) =>
    act(async () => {
        client.setQueryData(characterSheetQueryKey('brenna'), now);
        await jest.advanceTimersByTimeAsync(0);
    });

describe('a failed change', () => {
    it.each<
        [
            what: string,
            before: Partial<CharacterSheet>,
            button: string,
            reply: Reply,
            now: Partial<CharacterSheet> | null,
            says: string,
        ]
    >([
        [
            'refused',
            { conditions: [POISONED] },
            'Poisoned',
            'refused',
            null,
            `Poisoned wasn't removed. ${REFUSAL}Dismiss`,
        ],
        [
            'not on the refreshed sheet',
            { conditions: [] },
            'Prone',
            'dropped',
            { conditions: [] },
            'Prone may not have been added. The connection dropped.Try again',
        ],
        [
            'stale, and not on the refreshed sheet',
            { conditions: [withRounds(3)] },
            'One round more',
            'stale',
            { conditions: [withRounds(3)] },
            'Poisoned may not have been set to last 4 rounds. The sheet had changed.Try again',
        ],
        [
            'on a count that has moved',
            { exhaustion_level: 1, conditions: [] },
            'Raise exhaustion',
            'stale',
            { exhaustion_level: 3, conditions: [] },
            "Exhaustion may already have been changed to 2. The sheet had changed. What's shown now may include it.Dismiss",
        ],
        [
            'on rounds that have moved',
            { conditions: [withRounds(4)] },
            'Count down Poisoned',
            'dropped',
            { conditions: [withRounds(1)] },
            `Poisoned may already have been set to last 3 rounds. The connection dropped. What's shown now may include it.Dismiss`,
        ],
        [
            'on a condition that has gone',
            { conditions: [withRounds(4)] },
            'Count down Poisoned',
            'stale',
            { conditions: [] },
            "Poisoned may already have been set to last 3 rounds. The sheet had changed. What's shown now may include it.Dismiss",
        ],
    ])('%s', async (_what, before, button, reply, now, says) => {
        await openStatus(before);
        await press(button);
        await fail(0, reply, now ? sheetWith(now, 1) : undefined);

        expect(failures()).toEqual([says]);
    });

    it.each<[string, Partial<CharacterSheet>, string, Reply, Partial<CharacterSheet>]>([
        ['adding', { conditions: [] }, 'Poisoned', 'stale', { conditions: [POISONED] }],
        ['removing', { conditions: [POISONED] }, 'Poisoned', 'dropped', { conditions: [] }],
        [
            'counting down',
            { conditions: [withRounds(3)] },
            'Count down Poisoned',
            'stale',
            { conditions: [withRounds(2)] },
        ],
        [
            'exhaustion',
            { exhaustion_level: 1 },
            'Raise exhaustion',
            'dropped',
            { exhaustion_level: 2 },
        ],
        ['a spell', {}, 'End concentration', 'dropped', { concentration: null }],
    ])('says nothing of %s that turns out to be saved', async (_what, before, name, reply, now) => {
        await openStatus(before);
        await press(name);
        await fail(0, reply, sheetWith(now, 1));

        expect(failures()).toEqual([]);
    });

    it("says that the app couldn't check, until a refresh finds it saved", async () => {
        const { client } = await openStatus({ exhaustion_level: 1 });
        await press('Raise exhaustion');
        await fail(0, 'dropped');
        await act(async () => requests[1].drop());

        expect(failures()).toEqual([
            "Exhaustion may not have been changed to 2. The app couldn't check.Try again",
        ]);

        await refresh(client, sheetWith({ exhaustion_level: 2 }, 1));

        expect(failures()).toEqual([]);

        // Another device lowers it. That says nothing about the change, which is over.
        await refresh(client, sheetWith({ exhaustion_level: 1 }, 2));

        expect(failures()).toEqual([]);
    });

    it('can be made again when it was never sent, though the tap before it was saved', async () => {
        await openStatus({ exhaustion_level: 1 });
        await press('Raise exhaustion');
        await press('Raise exhaustion');
        await fail(0, 'dropped', sheetWith({ exhaustion_level: 2 }, 1));

        expect(requests).toHaveLength(2);

        expect(failures()).toEqual([
            "Exhaustion wasn't changed to 3. The sheet had changed.Try again",
        ]);
    });

    it("isn't mistaken for an earlier one that the player dismissed", async () => {
        const { client } = await openStatus({ exhaustion_level: 1 });
        await press('Raise exhaustion');
        await fail(0, 'dropped');
        await act(async () => requests[1].drop());
        await press('Close');
        await reopen();
        await press('Lower exhaustion');
        // The app still can't fetch the sheet, so it doesn't send this one.
        await act(async () => requests[2].drop());
        await refresh(client, sheetWith({ exhaustion_level: 2 }, 1));

        expect(failures()).toEqual([
            "Exhaustion wasn't changed to 0. The app couldn't check.Try again",
        ]);
    });

    it('compares a run of taps with the sheet from before the first', async () => {
        await openStatus({ exhaustion_level: 1 });
        await press('Raise exhaustion');
        await press('Raise exhaustion');
        await fail(0, 'dropped', sheetWith({ exhaustion_level: 1 }, 0));
        await fail(2, 'stale', sheetWith({ exhaustion_level: 2 }, 1));

        // The first may be the one that was saved.
        expect(failures()).toEqual([
            "Exhaustion may already have been changed to 3. The sheet had changed. What's shown now may include it.Dismiss",
        ]);
    });

    it("never writes a second tap over another device's rounds", async () => {
        const { client } = await openStatus({ conditions: [withRounds(4)] });
        await press('Count down Poisoned');
        // The player still sees 3, and counts on from that.
        const theirs = sheetWith({ conditions: [withRounds(9)] }, 1);
        await refresh(client, theirs);
        await press('Count down Poisoned');
        await fail(0, 'stale', theirs);

        expect(requests.filter(({ method }) => method === 'PATCH')).toHaveLength(1);

        expect(failures()).toEqual([
            "Poisoned wasn't set to last 2 rounds. The sheet had changed.Try again",
        ]);
    });

    it('is made again only when the player asks, on the new version', async () => {
        await openStatus({ conditions: [] });
        await press('Prone');
        await fail(0, 'stale', sheetWith({ conditions: [] }, 4));

        expect(requests).toHaveLength(2);

        await press('Try again');

        expect(failures()).toEqual([]);

        expect(requests[2].body).toEqual({
            lock_version: 4,
            kind: 'add_condition',
            key: 'prone',
            ends: { kind: 'by_hand', rounds: null },
        });
    });

    it('opens the row of a condition that another try adds', async () => {
        await openStatus({ conditions: [POISONED] });
        await press('Prone');
        await fail(0, 'dropped', sheetWith({ conditions: [POISONED] }));
        await press('Try again');
        await act(async () =>
            requests[2].respond(200, sheetWith({ conditions: [POISONED, PRONE] }, 1)),
        );

        expect(screen.getByLabelText('When Prone ends')).toBeOnTheScreen();
    });

    it('shows under its row of the grid, or under the grid when its effect has gone', async () => {
        await openStatus({ conditions: [withRounds(3)] });
        await press('Blinded');
        await press('Count down Poisoned');
        await fail(0, 'refused');
        await fail(1, 'stale', sheetWith({ conditions: [] }, 1));

        const order = status()
            .getAllByTestId(/^(condition-.*|warning-strip)$/)
            .map(({ props }) => props.testID);

        // Three columns, so Blinded's strip comes after Deafened.
        expect(order.slice(2, 5)).toEqual([
            'condition-deafened',
            'warning-strip',
            'condition-frightened',
        ]);

        expect(order.slice(-2)).toEqual(['condition-unconscious', 'warning-strip']);

        const grid = within(status().getByLabelText('Conditions'));

        expect(grid.getAllByTestId('warning-strip')).toHaveLength(1);
    });

    it('shows beside its own control, and leaves the others alone', async () => {
        await openStatus({ conditions: [withRounds(2), PRONE], exhaustion_level: 0 });
        await press('Count down Poisoned');
        await press('Raise exhaustion');
        await fail(0, 'refused');
        await fail(1, 'refused');

        expect(failures()).toEqual([
            `Poisoned wasn't set to last 1 round. ${REFUSAL}Dismiss`,
            `Exhaustion wasn't changed to 1. ${REFUSAL}Dismiss`,
        ]);

        const [poisoned, prone] = screen.getAllByTestId('condition-effect');

        expect(within(poisoned).getByTestId('warning-strip')).toBeOnTheScreen();

        expect(within(prone).queryByTestId('warning-strip')).toBeNull();

        await fireEvent.press(within(poisoned).getByRole('button', { name: 'Dismiss' }));

        expect(failures()).toEqual([`Exhaustion wasn't changed to 1. ${REFUSAL}Dismiss`]);
    });

    it('is forgotten on closing, and kept when it comes after that', async () => {
        await openStatus({ conditions: [] });
        await press('Prone');
        await fail(0, 'refused');
        await press('Stunned');
        await press('Close');
        await fail(1, 'refused');
        await reopen();

        expect(failures()).toEqual([`Stunned wasn't added. ${REFUSAL}Dismiss`]);
    });

    it('gives focus to its control when a refresh finds it saved', async () => {
        const page = mockWebPage();
        const { client } = await openStatus({ conditions: [] });
        await press('Prone');
        await fail(0, 'dropped');
        await act(async () => requests[1].drop());
        await focus(status().getByRole('button', { name: 'Try again' }));
        await refresh(client, sheetWith({ conditions: [PRONE] }, 1));

        expect(page.focusedAttribute('data-testid')).toBe('condition-prone');

        page.restore();
    });

    it('is read out on native', async () => {
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await openStatus({ conditions: [] });
        await press('Prone');
        await fail(0, 'refused');

        expect(announce).toHaveBeenLastCalledWith(`Prone wasn't added. ${REFUSAL}`);
    });

    it.each([
        ['Prone', 'dropped', 'Try again', 'condition-prone'],
        ['Prone', 'refused', 'Dismiss', 'condition-prone'],
        ['Raise exhaustion', 'refused', 'Dismiss', 'Raise exhaustion'],
        ['Count down Poisoned', 'stale', 'Dismiss', 'condition-poisoned'],
    ] as const)('gives focus from %s, %s, to its control', async (name, reply, action, target) => {
        const page = mockWebPage();
        await openStatus({ conditions: [withRounds(3)] });
        await press(name);
        // The refresh finds the condition gone.
        const now = sheetWith({ conditions: [] }, reply === 'stale' ? 1 : 0);
        await fail(0, reply, reply === 'refused' ? undefined : now);
        await press(action);

        expect(page.focusedAttribute('aria-label') ?? page.focusedAttribute('data-testid')).toBe(
            target,
        );

        page.restore();
    });
});

describe('a custom condition that failed', () => {
    const SLOWED = activeCondition('91', 'Slowed');
    /** Another with the same name, which the sheet puts under the first. */
    const TWICE = {
        ...SLOWED,
        instances: 2,
        effects: [...SLOWED.effects, { ...SLOWED.effects[0], id: 'effect-92' }],
    };
    const SLOWED_TO_A_REST = ending(SLOWED, { kind: 'any_rest', rounds: null });
    const button = (name: string) => addCondition().getByRole('button', { name });
    const pressHere = async (name: string) => fireEvent.press(button(name));

    /** Adds Slowed, ending by hand, without an answer yet. */
    async function add(conditions: CharacterSheet['conditions'] = []) {
        const view = await openStatus({ conditions });
        await openCustom('Slowed');
        await pressHere('Add Slowed');
        return view;
    }

    it.each<[string, CharacterSheet['conditions'], Reply, CharacterSheet['conditions'], string]>([
        ['refused', [], 'refused', [], `Slowed wasn't added. ${REFUSAL}Dismiss`],
        [
            'not on the refreshed sheet',
            [],
            'dropped',
            [PRONE],
            'Slowed may not have been added. The connection dropped.Try again',
        ],
        [
            'stale, beside one that the player already had',
            [SLOWED],
            'stale',
            [SLOWED],
            'Slowed may not have been added. The sheet had changed.Try again',
        ],
        [
            'stale, with a new one that ends another way',
            [],
            'stale',
            [SLOWED_TO_A_REST],
            'Slowed may already have been added. The sheet had changed. Status now has one that lasts until any rest, which may be it.Dismiss',
        ],
    ])('keeps its name when it is %s', async (_what, before, reply, now, says) => {
        await add(before);
        await fail(0, reply, reply === 'refused' ? undefined : sheetWith({ conditions: now }, 1));

        expect(failures()).toEqual([says]);

        expect(nameField().props.value).toBe('Slowed');
    });

    it.each([
        ['the first of its name', [], [SLOWED], 'stale'],
        ['another of its name', [SLOWED], [TWICE], 'dropped'],
    ] as const)(
        'counts as added when the sheet has it, as %s',
        async (_what, before, now, reply) => {
            const page = mockWebPage();
            await add([...before]);
            await fail(0, reply, sheetWith({ conditions: [...now] }, 1));

            expect(screen.queryByLabelText('Add condition')).toBeNull();

            expect(failures()).toEqual([]);

            expect(status().getByLabelText('When Slowed ends')).toBeOnTheScreen();

            expect(focusedProps(page).accessibilityState.expanded).toBe(true);

            page.restore();
        },
    );

    it('counts as added once a later refresh finds it', async () => {
        const { client } = await add();
        await fail(0, 'dropped');
        await act(async () => requests[1].drop());

        expect(failures()).toEqual([
            "Slowed may not have been added. The app couldn't check.Try again",
        ]);

        await refresh(client, sheetWith({ conditions: [SLOWED] }, 1));

        expect(screen.queryByLabelText('Add condition')).toBeNull();
    });

    it('is made again only when the player asks, on the new version', async () => {
        await add();
        await fail(0, 'stale', sheetWith({ conditions: [] }, 4));

        expect(requests).toHaveLength(2);

        await pressHere('Try again');

        expect(requests[2].body).toEqual({
            lock_version: 4,
            kind: 'add_custom_condition',
            name: 'Slowed',
            ends: { kind: 'by_hand', rounds: null },
        });
    });

    it("can't be added again while it may be there, until the player dismisses that", async () => {
        await add();
        await fail(0, 'stale', sheetWith({ conditions: [SLOWED_TO_A_REST] }, 1));

        expect(button('Dismiss the warning first')).toBeDisabled();

        await pressHere('Dismiss');

        expect(failures()).toEqual([]);

        expect(button('Add Slowed')).toBeEnabled();
    });

    it.each([
        ['Add condition', async () => pressHere('Close')],
        [
            'Status',
            async () => {
                await pressHere('Close');
                await press('Close');
            },
        ],
    ])('waits in Custom when it comes after %s has closed', async (what, close) => {
        await openStatus({ conditions: [] });
        await openCustom('Slowed');
        await fireEvent.press(addCondition().getByRole('radio', { name: 'Long rest' }));
        await pressHere('Add Slowed');
        await close();
        await fail(0, 'refused');
        if (what === 'Status') await reopen();
        await openCustom();

        expect(failures()).toEqual([`Slowed wasn't added. ${REFUSAL}Dismiss`]);

        expect(nameField().props.value).toBe('Slowed');

        expect(addCondition().getByRole('radio', { checked: true })).toHaveAccessibleName(
            'Long rest',
        );
    });

    it('shows under Custom once Add condition has closed, with a way back to it', async () => {
        await add();
        await pressHere('Close');
        await fail(0, 'refused');

        const grid = within(status().getByLabelText('Conditions'));

        expect(grid.getAllByTestId('warning-strip')).toHaveLength(1);

        expect(failures()).toEqual([`Slowed wasn't added. ${REFUSAL}Open Custom`]);

        await press('Open Custom');

        expect(nameField().props.value).toBe('Slowed');

        // The form has its own, so the one under it isn't read out as well.
        expect(failures()).toEqual([`Slowed wasn't added. ${REFUSAL}Dismiss`]);

        await pressHere('Close');
        await press('Close');
        await reopen();

        expect(failures()).toEqual([`Slowed wasn't added. ${REFUSAL}Open Custom`]);
    });

    it("isn't found in a standard condition of the same name", async () => {
        await openStatus({ conditions: [] });
        await openCustom('Prone');
        await pressHere('Add Prone');
        await fail(0, 'stale', sheetWith({ conditions: [PRONE] }, 1));

        expect(failures()).toEqual([
            'Prone may not have been added. The sheet had changed.Try again',
        ]);
    });

    it('gives focus to the name when a warning stops Add from being pressed', async () => {
        const page = mockWebPage();
        // Jest's fields have a focus of their own, which the page doesn't see.
        const focusField = jest.mocked(
            (TextInput as unknown as { prototype: { focus: () => void } }).prototype.focus,
        );
        focusField.mockClear();
        await add();
        await focus(button('Saving'));
        await fail(0, 'stale', sheetWith({ conditions: [SLOWED_TO_A_REST] }, 1));

        expect(focusField).toHaveBeenCalledTimes(1);

        page.restore();
    });

    it.each([
        ['refused', 'Dismiss', 'Add Slowed'],
        ['dropped', 'Try again', 'Saving'],
    ] as const)('gives focus to Add when it was %s', async (reply, action, label) => {
        const page = mockWebPage();
        await add();
        await fail(0, reply, reply === 'refused' ? undefined : sheetWith({ conditions: [] }));
        await pressHere(action);

        expect(textOf(focusedProps(page).children)).toBe(label);

        page.restore();
    });
});
