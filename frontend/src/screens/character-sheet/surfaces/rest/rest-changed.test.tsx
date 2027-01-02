import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type {
    LongRestPreview,
    RestUnchanged,
    ShortRestPreview,
} from '@/api/character-sheet-writes';
import { texts } from '@/test-utils/sheet-queries';
import { mockWebPage, type WebPage } from '@/test-utils/web-page';

import {
    answer,
    BOTH_SPENT,
    button,
    choose,
    DEFAULT_SPLIT,
    drop,
    ESTIMATE,
    example,
    EXHAUSTED,
    holdRequestsInEachTest,
    inPad,
    isOpen,
    openLongRest,
    openRest,
    OTHER_SPLIT,
    press,
    previewOf,
    previews,
    reads,
    refuse,
    reply,
    requests,
    rests,
    rows,
    sheetWith,
    strips,
    withoutDice,
} from './test-helpers';

holdRequestsInEachTest();

const DICE = 'brenna-res-hit-dice';
/** The example of a rest taken from Brenna's sheet. */
const TAKEN = 'a staged roll of 6 and 5 heals to the maximum';
const PORTENT = 'vesper-res-portent';
/** A row that a short rest leaves alone. */
const unchanged = (
    kind: RestUnchanged['kind'],
    resource_id: string | null,
    name: string,
    current: number,
    maximum: number,
): RestUnchanged => ({
    ...{ kind, effect_id: null, resource_id, name, current, maximum },
    detail: 'Back after a long rest',
});

const threeLeft = (version = 1) =>
    sheetWith('brenna', { resources: { [DICE]: { current: 3 } } }, version);

/** The estimate for two dice once one has been spent somewhere else. */
function threeLeftEstimate(version = 1): ShortRestPreview {
    const estimate = previewOf(ESTIMATE, version) as ShortRestPreview;
    return {
        ...estimate,
        changes: estimate.changes.map((row) =>
            row.kind === 'hit_dice' ? { ...row, before: 3, after: 1 } : row,
        ),
    };
}

/** Opens Rest and chooses two dice, which Rails has estimated. */
async function chooseTwo() {
    const view = await openRest();
    await reply(withoutDice());
    await press('One more');
    await press('One more');
    await reply(previewOf(ESTIMATE));
    return view;
}

/** Opens Rest, ready to take a short rest without dice. */
async function openReady(width?: number) {
    const view = await openRest(undefined, width);
    await reply(withoutDice());
    return view;
}

/** Spends a slot in Play. */
const spendPactSlot = () =>
    fireEvent(screen.getByRole('adjustable', { name: 'Pact magic' }), 'accessibilityAction', {
        nativeEvent: { actionName: 'decrement' },
    });

describe('a sheet that changes while Rest is open', () => {
    it('says what changed, and marks the row that moved', async () => {
        const { refresh } = await chooseTwo();
        await refresh(threeLeft());

        expect(button('Roll or enter 2 hit dice')).toBeDisabled();

        await reply(threeLeftEstimate());

        expect(strips()).toEqual([
            'The sheet changed while this was open. Hit dice went from 4 to 3. Your choices are kept. Check what changes, then rest.',
        ]);

        expect(rows()).toContain('Hit dice | 2 spent to heal | Was 4 → 2 | 3 → 1');

        // The player has seen it by now.
        await press('One less');

        expect(strips()).toEqual([]);
    });

    it("doesn't mark a row that only the player's own choice moved", async () => {
        const { refresh } = await chooseTwo();
        await press('One less');
        await refresh(sheetWith('brenna', { hit_points: { current: 30 } }, 1));
        const estimate = previewOf(ESTIMATE, 1);
        const changes = estimate.changes.map((row) => {
            if (row.kind === 'hit_points') return { ...row, before: 30, after: 36 };
            return row.kind === 'hit_dice' ? { ...row, detail: '1 spent to heal', after: 3 } : row;
        });
        await reply({ ...estimate, changes } as ShortRestPreview);

        expect(rows()).toContain('Hit points | Whatever the hit dice roll | Was 31 | 30 → 36');

        expect(rows()).toContain('Hit dice | 1 spent to heal | 4 → 3');
    });

    it('marks what stays, and what had nothing to get back before', async () => {
        const { refresh } = await openRest(sheetWith('vesper'));
        const short = (slots: number, portent: number, lock_version: number) => ({
            ...withoutDice(lock_version),
            changes: [],
            unchanged: [
                unchanged('spell_slots', null, 'Spell slots', slots, 9),
                unchanged('resource', PORTENT, 'Portent', portent, 2),
            ],
        });
        await reply(short(4, 1, 0));
        const one = { 'vesper-res-slot-1': { current: 1 } };
        await refresh(sheetWith('vesper', { resources: one }, 1));
        await reply(short(3, 1, 1));

        expect(rows()).toEqual([
            'Spell slots | Back after a long rest | Was 4 | 3 of 9',
            'Portent | Back after a long rest | 1 of 2',
        ]);
    });

    it('marks a new row with what the sheet had', async () => {
        const sheet = (portent: number, version: number) => {
            const resources = { ...BOTH_SPENT.resources, [PORTENT]: { current: portent } };
            return sheetWith('vesper', { resources }, version);
        };
        const { refresh } = await openRest(sheet(2, 0));
        await choose('Long rest');
        const long = previewOf(DEFAULT_SPLIT);
        const isPortent = ({ name }: { name: string }) => name === 'Portent';
        await reply({
            ...long,
            changes: long.changes.filter((row) => !isPortent(row)),
        } as LongRestPreview);
        await refresh(sheet(1, 1));
        await reply({ ...long, lock_version: 1 });

        expect(rows().filter((row) => row.includes('Was'))).toEqual([
            'Portent | Back after a long rest | Was 2 | 1 → 2',
        ]);
    });

    it('brings a number of dice down to what is left', async () => {
        const { refresh } = await chooseTwo();
        await refresh(sheetWith('brenna', { resources: { [DICE]: { current: 1 } } }, 1));

        expect(previews().at(-1)!.body).toMatchObject({ hit_dice: [{ count: 1 }] });

        expect(strips()[0]).toContain(
            'Hit dice went from 4 to 1. There were fewer hit dice left than you chose, so the number came down.',
        );

        expect(button('Roll or enter 1 hit die')).toBeDisabled();

        // Only the player puts it back up.
        await refresh(sheetWith('brenna', {}, 2));

        expect(previews().at(-1)!.body).toMatchObject({
            lock_version: 2,
            hit_dice: [{ count: 1 }],
        });

        expect(strips()).toEqual([
            'The sheet changed while this was open. There were fewer hit dice left than you chose, so the number came down. Check what changes, then rest.',
        ]);
    });

    it('goes back to the proposed split when Rails refuses the other', async () => {
        const { refresh } = await openLongRest(DEFAULT_SPLIT);
        await press('Recover one less of Rogue hit dice');
        await reply(previewOf(OTHER_SPLIT));
        const newer = sheetWith(
            'vesper',
            { resources: { 'vesper-res-rogue-hit-dice': { current: 1 } } },
            1,
        );
        await refresh(newer);

        // Still worth asking for, because only Rails knows how many come back.
        expect(previews().at(-1)!.body).toEqual({
            ...example(OTHER_SPLIT).request.body,
            lock_version: 1,
        });

        await refuse(
            previews().at(-1)!,
            422,
            'invalid_input',
            'Recovered hit dice have to add up.',
        );

        expect(previews().at(-1)!.body).toMatchObject({ recovery: null, lock_version: 1 });

        await reply(previewOf(DEFAULT_SPLIT, 1));

        expect(strips()[0]).toContain(
            'Your split of the hit dice no longer fit, so the largest come back first.',
        );

        // The split is fine again, but Rest has already said that it's gone.
        await refresh({ ...example(DEFAULT_SPLIT).before, lock_version: 2 });

        expect(previews().at(-1)!.body).toMatchObject({ recovery: null, lock_version: 2 });

        await reply(previewOf(DEFAULT_SPLIT, 2));

        expect(strips()[0]).toContain('Your split of the hit dice no longer fit');

        await press('Take a long rest');

        expect(rests()[0].body).toMatchObject({ recovery: null, lock_version: 2 });
    });

    it('says nothing when the change has nothing to do with a rest', async () => {
        const { refresh } = await openReady();
        const brenna = sheetWith('brenna');
        await refresh({ ...brenna, notes: 'Ask Tamsin.', lock_version: 1 });
        await reply(withoutDice(1));

        expect(strips()).toEqual([]);

        await press('Take a short rest');

        expect(rests()[0].body).toMatchObject({ lock_version: 1 });
    });

    it('waits for a change in Play beside it to be saved and previewed', async () => {
        await openReady(1440);
        await spendPactSlot();

        expect(button('Working out the rest')).toBeDisabled();

        const write = requests.find(({ path }) => path.startsWith('brenna/resources/'))!;
        const spent = { resources: { 'brenna-res-pact': { current: 0 } } };
        await answer(write, 200, sheetWith('brenna', spent, 1));

        expect(button('Working out the rest')).toBeDisabled();

        expect(previews().at(-1)!.body).toMatchObject({ lock_version: 1 });

        await reply(withoutDice(1));

        expect(strips()).toEqual([expect.stringContaining('Pact magic went from 1 to 0.')]);

        expect(button('Take a short rest')).toBeEnabled();
    });
});

describe('taking a rest', () => {
    const rested = () => example(TAKEN).after!;

    it('sends one rest, then closes on the new sheet', async () => {
        const { client } = await openReady();
        await press('Take a short rest');

        expect(button('Resting')).toBeDisabled();

        expect(rests()).toHaveLength(1);

        await answer(rests()[0], 200, rested());

        expect(isOpen()).toBe(false);

        expect(client.getQueryData(['characters', 'sheet', 'brenna'])).toEqual(rested());

        expect(rests()).toHaveLength(1);
    });

    it("leaves what the player opens next alone when the reply comes after it's closed", async () => {
        await openReady();
        await press('Take a short rest');
        await press('Close');
        await fireEvent.press(screen.getByRole('button', { name: 'Rest' }));
        await answer(rests()[0], 200, rested());

        expect(isOpen()).toBe(true);
    });

    it("shows Rails' own sentence when it refuses", async () => {
        await openReady();
        await press('Take a short rest');
        await refuse(rests()[0], 422, 'invalid_input', 'Not today.');

        expect(strips()).toEqual(["The rest wasn't taken. Not today."]);

        expect(reads()).toEqual([]);

        expect(button('Take a short rest')).toBeEnabled();
    });

    it.each([
        ['a lost reply', () => drop(rests()[0]), 'The connection dropped.'],
        ['a conflict', () => refuse(rests()[0], 409, 'stale_version'), 'The sheet had changed.'],
    ])(
        'says it may have been taken when the sheet has moved after %s',
        async (_what, fail, reason) => {
            await openReady();
            await press('Take a short rest');
            await fail();

            expect(button('Resting')).toBeDisabled();

            await answer(reads()[0], 200, rested());
            await reply({ ...withoutDice(1), changes: [] });

            expect(strips()).toEqual([
                `The rest may already have been taken. ${reason} This is what the sheet has now, so check it before resting again.Dismiss`,
            ]);

            expect(button('Dismiss the warning')).toBeDisabled();

            expect(rests()).toHaveLength(1);

            await press('Dismiss');

            expect(strips()).toEqual([]);

            await press('Take a short rest');

            expect(rests()[1].body).toMatchObject({ lock_version: 1 });
        },
    );

    it.each([
        ['no longer fits', /Your split of the hit dice no longer fit.*Dismiss$/],
        ['still fits', /check it before resting again\.Dismiss$/],
    ])('mentions the split of a failed long rest only if it %s', async (what, says) => {
        await openLongRest(DEFAULT_SPLIT);
        await press('Recover one less of Rogue hit dice');
        await reply(previewOf(OTHER_SPLIT));
        await press('Take a long rest');
        await refuse(rests()[0], 409, 'stale_version');
        await answer(reads()[0], 200, { ...example(DEFAULT_SPLIT).before, lock_version: 1 });
        if (what === 'still fits') {
            await reply(previewOf(OTHER_SPLIT, 1));
        } else {
            await refuse(previews().at(-1)!, 422, 'invalid_input', 'They have to add up.');
            await reply(previewOf(DEFAULT_SPLIT, 1));
        }

        expect(strips()).toEqual([expect.stringMatching(says)]);
    });

    it('asks for a new preview when the sheet is the same after a lost reply', async () => {
        await openReady();
        await press('Take a short rest');
        await drop(rests()[0]);
        const asked = previews().length;
        await answer(reads()[0], 200, sheetWith('brenna'));

        expect(previews()).toHaveLength(asked + 1);

        expect(button('Working out the rest')).toBeDisabled();

        await reply(withoutDice());

        expect(strips()).toEqual([
            "The rest doesn't seem to have been taken. The connection dropped. The sheet is the same as before.",
        ]);

        expect(button('Take a short rest')).toBeEnabled();
    });

    it("says when the app couldn't check", async () => {
        await openReady();
        await press('Take a short rest');
        await drop(rests()[0]);
        await drop(reads()[0]);
        await drop(previews().at(-1)!);

        expect(strips()[0]).toBe(
            "The rest may have been taken. The connection dropped. The app couldn't check.",
        );

        expect(button('Take a short rest')).toBeDisabled();
    });

    it("shows a failure from before when it's opened again", async () => {
        await openReady();
        await press('Take a short rest');
        await press('Close');
        await refuse(rests()[0], 422, 'invalid_input', 'Not today.');
        await fireEvent.press(screen.getByRole('button', { name: 'Rest' }));

        expect(strips()).toEqual(["The rest wasn't taken. Not today."]);

        await press('Close');
        await fireEvent.press(screen.getByRole('button', { name: 'Rest' }));

        expect(strips()).toEqual([]);
    });

    it('tells screen readers of each', async () => {
        const announce = jest
            .spyOn(AccessibilityInfo, 'announceForAccessibility')
            .mockImplementation(() => {});
        const { refresh } = await openReady();
        await refresh(threeLeft());

        expect(announce).toHaveBeenLastCalledWith(
            expect.stringMatching(/^The sheet changed while this was open\./),
        );

        await refuse(previews().at(-1)!, 422, 'invalid_input', 'Not today.');

        expect(announce).toHaveBeenLastCalledWith("This rest can't be taken. Not today.");
    });
});

describe('a rest that failed after the screen closed', () => {
    /** The strip about the rest, among the sheet's warnings. */
    const onSheet = () =>
        screen
            .queryAllByTestId('warning-strip', { includeHiddenElements: true })
            .map((strip) => texts(strip).join(''))
            .filter((text) => text.startsWith('The rest'));
    const pressOpen = () => fireEvent.press(screen.getByRole('button', { name: 'Open Rest' }));
    async function restAndClose(width?: number) {
        const view = await openReady(width);
        await press('Take a short rest');
        await press(width === 390 ? 'Back' : 'Close');
        return view;
    }

    it.each([390, 820, 1440])(
        'shows once on the sheet until it has been seen in Rest, at %i',
        async (width) => {
            await restAndClose(width);

            expect(onSheet()).toEqual([]);

            await drop(rests()[0]);
            await answer(reads()[0], 200, example(TAKEN).after!);
            const warning =
                'The rest may already have been taken. The connection dropped. This is what the sheet has now, so check it before resting again.';

            expect(onSheet()).toEqual([`${warning}Open Rest`]);

            await pressOpen();
            await reply({ ...withoutDice(1), changes: [] });

            expect(strips()).toEqual([`${warning}Dismiss`]);

            expect(onSheet()).toHaveLength(1);

            expect(button('Dismiss the warning')).toBeDisabled();

            await press(width === 390 ? 'Back' : 'Close');

            expect(onSheet()).toEqual([]);

            expect(rests()).toHaveLength(1);
        },
    );

    it("shows Rails' own sentence, and tells screen readers", async () => {
        const announce = jest
            .spyOn(AccessibilityInfo, 'announceForAccessibility')
            .mockImplementation(() => {});
        await restAndClose();
        await refuse(rests()[0], 422, 'invalid_input', 'Not today.');

        expect(onSheet()).toEqual(["The rest wasn't taken. Not today.Open Rest"]);

        expect(announce).toHaveBeenLastCalledWith("The rest wasn't taken. Not today.");
    });

    it("knows it wasn't taken once Play saves something else from the same sheet", async () => {
        await restAndClose();
        await drop(rests()[0]);
        await answer(reads()[0], 200, sheetWith('brenna'));

        expect(onSheet()).toEqual([
            "The rest doesn't seem to have been taken. The connection dropped. The sheet is the same as before.Open Rest",
        ]);

        await spendPactSlot();
        const write = requests.find(({ path }) => path.startsWith('brenna/resources/'))!;
        const spent = { resources: { 'brenna-res-pact': { current: 0 } } };
        await answer(write, 200, sheetWith('brenna', spent, 1));

        expect(onSheet()).toEqual(["The rest wasn't taken. The connection dropped.Open Rest"]);
    });
});

describe('focus on the web', () => {
    let page: WebPage;

    beforeEach(() => {
        page = mockWebPage();
    });

    afterEach(() => page.restore());

    const focused = () => page.focusedAttribute('aria-label') ?? page.focusedAttribute('role');
    /** Gives a control focus. Jest's events stop at the first handler, so this starts above its own. */
    const focus = (control: ReturnType<typeof button>) => fireEvent(control.parent!, 'focus');
    async function enter(name: string) {
        await focus(button(name));
        await press(name);
        // `KeepsFocus` lets the page settle first.
        await act(() => jest.advanceTimersByTimeAsync(0));
    }
    const isOnSwitch = () =>
        page.focusedAttribute('role') === 'tab' &&
        page.focusedAttribute('aria-selected') === 'true';

    it.each([
        [390, 'Back'],
        [820, 'Close'],
    ])('goes back to Rest on closing, at %i', async (width, close) => {
        await openReady(width);
        await enter(close);

        expect(isOpen()).toBe(false);

        expect(page.focusedAttribute('data-plate-control')).toBe('rest');
    });

    it('goes to the other stepper button at either end', async () => {
        await openReady();
        await press('One more');
        await enter('One less');

        expect(focused()).toBe('One more');

        for (let count = 0; count < 4; count += 1) await enter('One more');

        expect(focused()).toBe('One less');
    });

    it('goes to the other button of a split', async () => {
        await openLongRest(DEFAULT_SPLIT);
        await enter('Recover one less of Rogue hit dice');
        await enter('Recover one less of Rogue hit dice');

        expect(focused()).toBe('Recover one more of Rogue hit dice');
    });

    it('goes to the length switch when neither stepper button works', async () => {
        const { refresh } = await openReady();
        await press('One more');
        await focus(button('One more'));
        await refresh(sheetWith('brenna', { resources: { [DICE]: { current: 0 } } }, 1));

        expect(isOnSwitch()).toBe(true);
    });

    it('goes to the length switch when the action is held', async () => {
        await openReady();
        await enter('Take a short rest');

        expect(isOnSwitch()).toBe(true);
    });

    it('goes to the length switch when a row, a question or an action goes', async () => {
        const { refresh } = await openLongRest(EXHAUSTED);
        await focus(inPad().getByRole('radio', { name: 'Yes' }));
        await refresh(sheetWith('brenna', {}, 1));

        expect(isOnSwitch()).toBe(true);

        page.blur();
        await drop(previews().at(-1)!);
        await enter('Try again');

        expect(isOnSwitch()).toBe(true);
    });

    it('leaves focus in Play alone', async () => {
        const { refresh } = await openLongRest(DEFAULT_SPLIT);
        page.focus.mockClear();
        const one = { resources: { 'vesper-res-rogue-hit-dice': { current: 1 } } };
        await refresh(sheetWith('vesper', one, 1) as CharacterSheet);
        await drop(previews().at(-1)!);

        expect(page.focus).not.toHaveBeenCalled();
    });
});
