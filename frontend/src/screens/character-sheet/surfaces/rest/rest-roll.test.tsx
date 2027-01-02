import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import type { HitDiceSpend, ShortRestWrite } from '@/api/character-sheet-writes';
import { texts } from '@/test-utils/sheet-queries';
import { mockWebPage, type WebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import {
    answer,
    button,
    drop,
    example,
    holdRequestsInEachTest,
    inPad,
    inRoll,
    isOpen,
    isRolling,
    openRest,
    pick,
    press,
    pressRoll,
    previewOf,
    previews,
    previewSpending,
    reads,
    refuse,
    reply,
    rests,
    rollNext,
    sheetWith,
    STAGED,
    strips,
    withoutDice,
} from './test-helpers';

holdRequestsInEachTest();

const DICE = 'brenna-res-hit-dice';
const WIZARD = 'vesper-res-wizard-hit-dice';
const ROGUE = 'vesper-res-rogue-hit-dice';
const THORN = { resource_id: 'thorn-res-hit-dice', name: 'Hit dice', die: 10, modifier: 3 };
const VESPERS = [
    { resource_id: WIZARD, name: 'Wizard hit dice', die: 6, available: 3, modifier: 0 },
    { resource_id: ROGUE, name: 'Rogue hit dice', die: 8, available: 2, modifier: 0 },
];

/** One of Brenna's spends, without a roll when `faces` is null. */
const spend = (count: number, faces: number[] | null = null): HitDiceSpend => ({
    ...{ resource_id: DICE, count, faces, total: null },
});
/** The dice in the latest preview the app asked for. */
const asked = () => (previews().at(-1)!.body as ShortRestWrite).hit_dice;
/** Answers the latest preview for the dice it asked about. */
const replyToDice = (pools?: typeof VESPERS, version?: number) =>
    reply(previewSpending(asked(), pools, version));
const accept = () => pressRoll('Use this roll');
const more = async (times: number) => {
    for (let time = 0; time < times; time += 1) await press('One more');
};
const sum = () => texts(inRoll().getByTestId('roll-sum')).join('');
const note = () => texts(inRoll().getByTestId('roll-note')).join('');
const hasButton = (name: string | RegExp) => inPad().queryByRole('button', { name }) !== null;
/** The accepted rolls listed in Rest, without their Change buttons. */
const rolled = () =>
    inPad()
        .queryAllByTestId('rolled-row')
        .map((row) => texts(row).slice(0, 2).join(' | '));
const brennaWith = (current: number, version = 1) =>
    sheetWith('brenna', { resources: { [DICE]: { current } } }, version);

/** Opens Rest for Brenna with some dice chosen. */
async function chooseDice(count: number, width?: number) {
    const view = await openRest(undefined, width);
    await reply(withoutDice());
    await more(count);
    await replyToDice();
    return view;
}

/** Rolls Brenna's unrolled dice in the app, and accepts what they show. */
async function rollFaces(...faces: number[]) {
    rollNext(8, ...faces);
    await press(/^Roll \d/);
    await accept();
    await replyToDice();
}

/** Opens Rest for Thorn at 20 hit points with five dice chosen. */
async function chooseFive(width?: number) {
    await openRest(sheetWith('thorn', { hit_points: { current: 20 } }), width);
    const pools = [{ ...THORN, available: 8 }];
    await reply(previewSpending([], pools));
    await more(5);
    await replyToDice(pools);
}

/**
 * Opens Rest for Vesper with a wizard's 4 accepted and one of the rogue's dice chosen. The function that
 * comes back leaves her some of the wizard's dice, as spending them in Play does.
 */
async function stageWizard(current_hit_points = 12) {
    const sheet = { hit_points: { current: current_hit_points } };
    const { refresh } = await openRest(sheetWith('vesper', sheet), 1440);
    await reply(previewSpending([], VESPERS));
    await more(1);
    await press('I rolled');
    await pressRoll('4');
    await accept();
    await pick(/^Rogue/);
    await more(1);
    await replyToDice(VESPERS);
    return (current: number) =>
        refresh(sheetWith('vesper', { ...sheet, resources: { [WIZARD]: { current } } }, 1));
}

describe('rolling in the app', () => {
    it('is offered once there are dice to roll', async () => {
        await openRest();
        await reply(withoutDice());

        expect(hasButton(/^Roll|^I rolled/)).toBe(false);

        await more(2);

        expect(button('Roll 2d8 + 4')).toBeEnabled();

        expect(button('I rolled')).toBeEnabled();
    });

    it('waits for Rails to say what the dice are', async () => {
        await openRest();
        await more(2);

        expect(hasButton(/^Roll \d|^I rolled/)).toBe(false);

        await replyToDice();

        expect(button('Roll 2d8 + 4')).toBeEnabled();

        expect(button('I rolled')).toBeEnabled();
    });

    it('shows its result at once, and stages it without resting', async () => {
        await chooseDice(2);
        rollNext(8, 6, 5);
        const sent = previews().length;
        await press('Roll 2d8 + 4');

        expect(inRoll().getByRole('button', { name: 'First die, 6, d8' })).toBeOnTheScreen();

        expect(inRoll().getByRole('button', { name: 'Second die, 5, d8' })).toBeOnTheScreen();

        expect(sum()).toBe('6 + 5 + 4 = 15');

        expect(note()).toBe(
            'Heals 13 when you take the short rest. Brenna reaches the maximum of 44, so 2 of the 15 are lost.',
        );

        expect(inRoll().queryByRole('button', { name: /^Roll/ })).toBeNull();

        expect(previews()).toHaveLength(sent);

        await accept();

        expect(isRolling()).toBe(false);

        expect(previews().at(-1)!.body).toEqual(example(STAGED).request.body);

        // Only the estimate has been previewed so far.
        expect(button('Working out the rest')).toBeDisabled();

        expect(rolled()).toEqual(['2d8 + 4 | Rolled 6 and 5']);

        await reply(previewOf(STAGED));

        expect(rolled()).toEqual(['2d8 + 4 | Rolled 6 and 5, for 15']);

        expect(hasButton(/^Roll|^I rolled/)).toBe(false);

        expect(rests()).toHaveLength(0);

        await press('Take a short rest');

        expect(rests().map(({ body }) => body)).toEqual([example(STAGED).request.body]);

        await answer(rests()[0], 200, example(STAGED).after!);

        expect(isOpen()).toBe(false);
    });

    it('lets any die be corrected', async () => {
        await chooseDice(2);
        rollNext(8, 6, 5);
        await press('Roll 2d8 + 4');

        expect(inRoll().queryByLabelText('What the die shows')).toBeNull();

        expect(inRoll().getByText('Tap a die to change it.')).toBeOnTheScreen();

        await pressRoll('Second die, 5, d8');
        await pressRoll('1');

        expect(sum()).toBe('6 + 1 + 4 = 11');

        expect(note()).toBe('Heals 11 when you take the short rest. Brenna goes from 31 to 42.');

        await accept();

        expect(asked()).toEqual([spend(2, [6, 1])]);
    });

    it('keeps one total for five dice', async () => {
        await chooseFive();
        rollNext(10, 1, 2, 3, 4, 10);
        await press('Roll 5d10 + 15');

        expect(sum()).toBe('20 + 15 = 35');

        await accept();

        expect(asked()).toMatchObject([{ count: 5, faces: null, total: 20 }]);
    });
});

describe('entering what was rolled', () => {
    it('fills one die after another', async () => {
        await chooseDice(2);
        await press('I rolled');

        expect(inRoll().getByRole('button', { name: 'First die, not entered, d8' })).toBeSelected();

        expect(note()).toBe('Tap what the first die shows. The +4 is added for you.');

        const faces = within(inRoll().getByLabelText('What the die shows'));

        expect(faces.getAllByRole('button').map((face) => texts(face).join(''))).toEqual(
            Array.from({ length: 8 }, (_, index) => String(index + 1)),
        );

        await pressRoll('5');

        expect(sum()).toBe('5 + ? + 4');

        expect(note()).toBe('Tap what the second die shows. The +4 is added for you.');

        expect(inRoll().getByRole('button', { name: 'Enter both dice' })).toBeDisabled();

        await pressRoll('6');

        // A second tap by mistake must still land on a face.
        expect(inRoll().getByLabelText('What the die shows')).toBeOnTheScreen();

        expect(sum()).toBe('5 + 6 + 4 = 15');

        await accept();

        expect(asked()).toEqual([spend(2, [5, 6])]);
    });

    it.each([
        [1, 'Enter the die'],
        [3, 'Enter every die'],
    ])('says what is missing from %i', async (count, label) => {
        await chooseDice(count);
        await press('I rolled');

        expect(inRoll().getByRole('button', { name: label })).toBeDisabled();
    });

    it('has a face for each of four dice, and any can be corrected', async () => {
        await chooseDice(4);
        await press('I rolled');
        for (const face of ['1', '2', '3', '4']) await pressRoll(face);
        await pressRoll('Third die, 3, d8');
        await pressRoll('8');
        await accept();

        expect(asked()).toEqual([spend(4, [1, 2, 8, 4])]);
    });

    it('takes one total for five dice or more, if the dice can make it', async () => {
        await chooseFive(390);
        await fireEvent(screen.getByLabelText('Rest', { exact: true }), 'show');
        await press('I rolled');

        expect(inRoll().queryByLabelText('Total of 5d10')).toBeNull();

        expect(inRoll().getByRole('button', { name: 'Enter the total' })).toBeDisabled();

        await pressRoll('5');
        await pressRoll('1');

        expect(inRoll().getByRole('button', { name: 'Enter 5 to 50' })).toBeDisabled();

        expect(note()).toBe('5d10 adds up to between 5 and 50.');

        await pressRoll('Clear');
        await pressRoll('4');

        expect(inRoll().getByRole('button', { name: 'Enter 5 to 50' })).toBeDisabled();

        await pressRoll('Delete the last digit');
        await pressRoll('2');
        await pressRoll('7');

        expect(sum()).toBe('27 + 15 = 42');

        expect(note()).toBe('Heals 42 when you take the short rest. Thorn goes from 20 to 62.');

        await accept();

        expect(asked()).toMatchObject([{ count: 5, faces: null, total: 27 }]);
    });

    it('takes a typed total in a wide window, and Enter accepts it', async () => {
        await chooseFive();
        await press('I rolled');
        const field = inRoll().getByLabelText('Total of 5d10');
        await fireEvent.changeText(field, '2.5');
        await fireEvent(field, 'submitEditing');

        expect(isRolling()).toBe(true);

        await fireEvent.changeText(field, '27');
        await fireEvent(field, 'submitEditing');

        expect(isRolling()).toBe(false);

        expect(asked()).toMatchObject([{ total: 27 }]);
    });

    it.each([
        ['android', 390, false],
        ['android', 800, true],
        ['ios', 390, false],
        ['ios', 800, true],
        ['web', 390, true],
    ] as const)('in a wide %s window %i tall, has a field: %s', async (os, height, hasField) => {
        const platform = jest.replaceProperty(Platform, 'OS', os);
        await chooseFive(844);
        await setWindow({ height });
        await press('I rolled');

        expect(inRoll().queryByLabelText('Total of 5d10') !== null).toBe(hasField);

        platform.restore();
    });

    it('keeps the total as the field comes and goes', async () => {
        await chooseFive();
        await press('I rolled');
        await fireEvent.changeText(inRoll().getByLabelText('Total of 5d10'), '51');
        await setWindow({ width: 390 });
        await fireEvent(screen.getByLabelText('Rest', { exact: true }), 'show');

        expect(inRoll().queryByLabelText('Total of 5d10')).toBeNull();

        expect(sum()).toBe('51 + 15');

        await pressRoll('Delete the last digit');
        await setWindow({ width: 820 });

        expect(inRoll().getByLabelText('Total of 5d10').props.value).toBe('5');
    });
});

describe('what a roll heals', () => {
    /** Enters one die for Brenna, with these hit points and this change to her pool. */
    const rollOne = async (hit_points: object, pool: object, face: number) => {
        await openRest(sheetWith('brenna', { hit_points }));
        const pools = [{ ...withoutDice().spending.pools[0], ...pool }];
        await reply(previewSpending([], pools));
        await more(1);
        await press('I rolled');
        await pressRoll(String(face));
    };

    it.each([
        ['stays at 0 or more', { modifier: -3 }, {}, 1, '1 − 3 = −2', 'Brenna stays at 31.'],
        [
            'is all lost at the maximum',
            {},
            { current: 44 },
            6,
            '6 + 2 = 8',
            'Brenna is already at the maximum of 44, so the full 8 is lost.',
        ],
        [
            'loses nothing at the maximum when there is nothing to lose',
            { modifier: -3 },
            { current: 44 },
            1,
            '1 − 3 = −2',
            'Brenna is already at the maximum of 44.',
        ],
    ])('%s', async (_what, pool, hit_points, face, total, detail) => {
        await rollOne(hit_points, pool, face);

        expect(sum()).toBe(total);

        expect(note()).toBe(`Heals 0 when you take the short rest. ${detail}`);
    });

    it.each(['current', 'maximum'])(
        "isn't worked out without the %s hit points",
        async (missing) => {
            await rollOne({ [missing]: null }, {}, 6);

            expect(sum()).toBe('6 + 2 = 8');

            expect(note()).toBe(
                "Brenna's current and maximum hit points aren't both recorded, so there's no telling what this would heal.",
            );
        },
    );

    it('is all lost when what is staged already reaches the maximum', async () => {
        await stageWizard(22);
        await press('I rolled');
        await pressRoll('7');

        expect(note()).toBe(
            "Heals 0 when you take the short rest. Counting what you've already rolled, Vesper is at the maximum of 26, so the full 7 is lost.",
        );
    });

    it('counts what is staged already towards the maximum', async () => {
        await openRest(sheetWith('vesper'));
        await reply(previewSpending([], VESPERS));
        await more(2);
        await press('I rolled');
        await pressRoll('6');
        await pressRoll('6');
        await accept();
        await pick(/^Rogue/);
        await more(1);
        await press('I rolled');
        await pressRoll('7');

        expect(note()).toBe(
            "Heals 2 when you take the short rest. Counting what you've already rolled, Vesper reaches the maximum of 26, so 5 of the 7 are lost.",
        );
    });
});

describe('a staged roll', () => {
    it('is dropped when the roll is closed without accepting it', async () => {
        await chooseDice(2);
        rollNext(8, 6, 5);
        await press('Roll 2d8 + 4');
        const sent = previews().length;
        await pressRoll('Close');

        expect(rolled()).toEqual([]);

        expect(button('Roll or enter 2 hit dice')).toBeDisabled();

        expect(previews()).toHaveLength(sent);

        expect(rests()).toHaveLength(0);
    });

    it('is dropped with Rest', async () => {
        await chooseDice(2);
        await rollFaces(6, 5);
        await press('Close');

        expect(rests()).toHaveLength(0);

        await fireEvent.press(screen.getByRole('button', { name: 'Rest' }));

        expect(asked()).toEqual([]);
    });

    it('can be changed, and stays as it was unless the change is accepted', async () => {
        await chooseDice(2);
        await rollFaces(6, 5);
        await press('Change 2d8 + 4, rolled 6 and 5');

        expect(inRoll().getByRole('button', { name: 'First die, 6, d8' })).toBeOnTheScreen();

        await pressRoll('First die, 6, d8');
        await pressRoll('2');
        await pressRoll('Close');

        expect(rolled()).toEqual(['2d8 + 4 | Rolled 6 and 5, for 15']);

        await press('Change 2d8 + 4, rolled 6 and 5');
        await pressRoll('First die, 6, d8');
        await pressRoll('2');
        await accept();
        await replyToDice();

        expect(rolled()).toEqual(['2d8 + 4 | Rolled 2 and 5, for 11']);
    });

    it('stays as another die is added, which gets a roll of its own', async () => {
        await chooseDice(1);
        await rollFaces(3);
        await more(1);

        expect(asked()).toEqual([spend(1, [3]), spend(1)]);

        await replyToDice();

        expect(button('Roll or enter 1 hit die')).toBeDisabled();

        expect(button('I rolled')).toBeEnabled();

        rollNext(8, 6);
        await press('Roll 1d8 + 2');

        expect(note()).toBe(
            "Heals 8 when you take the short rest. Counting what you've already rolled, Brenna goes from 31 to 44.",
        );

        await accept();
        await replyToDice();

        expect(rolled()).toEqual(['1d8 + 2 | Rolled 3, for 5', '1d8 + 2 | Rolled 6, for 8']);

        await press('Take a short rest');

        expect(rests()[0].body).toMatchObject({ hit_dice: [spend(1, [3]), spend(1, [6])] });
    });

    it('stays until the number goes below the dice that were rolled', async () => {
        await chooseDice(1);
        await rollFaces(3);
        await more(2);
        await press('One less');

        expect(asked()).toEqual([spend(1, [3]), spend(1)]);

        await rollFaces(6);

        expect(inPad().getByText('Taking a die away clears these rolls.')).toBeOnTheScreen();

        await press('One less');

        expect(asked()).toEqual([spend(1)]);

        expect(rolled()).toEqual([]);
    });

    it("isn't touched by another pool, and each has its own row", async () => {
        await openRest(sheetWith('vesper'));
        await reply(previewSpending([], VESPERS));
        await more(1);
        rollNext(6, 4);
        await press('Roll 1d6');
        await accept();
        await pick(/^Rogue/);
        await more(2);
        await replyToDice(VESPERS);

        expect(rolled()).toEqual(['Wizard 1d6 | Rolled 4']);

        expect(button('Roll or enter 2 hit dice')).toBeDisabled();

        rollNext(8, 3, 5);
        await press('Roll 2d8');
        await accept();
        await replyToDice(VESPERS);

        expect(rolled()).toEqual(['Wizard 1d6 | Rolled 4', 'Rogue 2d8 | Rolled 3 and 5, for 8']);

        await press('One less');

        expect(asked()).toMatchObject([
            { resource_id: WIZARD, faces: [4] },
            { resource_id: ROGUE, count: 1, faces: null },
        ]);
    });

    it('goes after those accepted before it, whichever dice were chosen first', async () => {
        await openRest(sheetWith('vesper'));
        await reply(previewSpending([], VESPERS));
        await more(1);
        await pick(/^Rogue/);
        await more(2);
        rollNext(8, 3, 5);
        await press('Roll 2d8');
        await accept();
        await pick(/^Wizard/);
        rollNext(6, 4);
        await press('Roll 1d6');
        await accept();
        await replyToDice(VESPERS);

        expect(rolled()).toEqual(['Rogue 2d8 | Rolled 3 and 5, for 8', 'Wizard 1d6 | Rolled 4']);

        // Changing the first leaves it there.
        await press('Change Rogue 2d8, rolled 3 and 5');
        await pressRoll('First die, 3, d8');
        await pressRoll('2');
        await accept();
        await replyToDice(VESPERS);
        await press('Take a short rest');

        expect(rests()[0].body).toMatchObject({
            hit_dice: [
                { resource_id: ROGUE, faces: [2, 5] },
                { resource_id: WIZARD, faces: [4] },
            ],
        });
    });

    it.each(['a lost reply', 'a conflict'])('is kept after %s, and not sent again', async (how) => {
        await chooseDice(2);
        await rollFaces(6, 5);
        await press('Take a short rest');
        if (how === 'a conflict') await refuse(rests()[0], 409, 'stale_version');
        else await drop(rests()[0]);
        await answer(reads()[0], 200, sheetWith('brenna'));
        await replyToDice();

        expect(rolled()).toEqual(['2d8 + 4 | Rolled 6 and 5, for 15']);

        // The sheet is the same, so there's nothing that could have cleared it.
        expect(strips().join()).not.toContain('kept');

        expect(rests()).toHaveLength(1);

        await press('Take a short rest');

        expect(rests()[1].body).toEqual(rests()[0].body);
    });
});

describe('a sheet that changes with a roll', () => {
    it('keeps one that still fits, and says so', async () => {
        const { refresh } = await chooseDice(2);
        await rollFaces(6, 5);
        await refresh(brennaWith(3));
        await replyToDice(undefined, 1);

        expect(strips()).toEqual([
            'The sheet changed while this was open. Hit dice went from 4 to 3. Your roll is kept. Check what changes, then rest.',
        ]);

        expect(button('Take a short rest')).toBeEnabled();
    });

    it('says so when there are dice without a roll too', async () => {
        const { refresh } = await chooseDice(1);
        await rollFaces(3);
        await more(1);
        await refresh(brennaWith(3));

        expect(strips()).toEqual([
            'The sheet changed while this was open. Hit dice went from 4 to 3. Your roll is kept. Check what changes, then rest.',
        ]);
    });

    it('takes dice without a roll first, and says the roll is kept', async () => {
        const { refresh } = await chooseDice(1);
        await rollFaces(3);
        await more(2);
        await refresh(brennaWith(1));

        expect(asked()).toEqual([spend(1, [3])]);

        expect(strips()[0]).toContain(
            'There were fewer hit dice left than you chose, so the number came down. Your roll is kept.',
        );
    });

    it("says another pool's roll is kept when one is gone", async () => {
        const leaveWizard = await stageWizard();
        await press('I rolled');
        await pressRoll('3');
        await accept();
        await leaveWizard(0);

        expect(asked()).toMatchObject([{ resource_id: ROGUE, faces: [3] }]);

        expect(strips()[0]).toContain('so that roll is gone. Your other roll is kept.');
    });

    it('clears the rolls of a pool with fewer dice left than were rolled', async () => {
        const { refresh } = await chooseDice(2);
        await rollFaces(6, 5);
        await refresh(brennaWith(1));
        await replyToDice(undefined, 1);

        expect(asked()).toEqual([spend(1)]);

        expect(strips()[0]).toContain(
            'There were fewer hit dice left than you rolled, so that roll is gone.',
        );

        expect(button('Roll or enter 1 hit die')).toBeDisabled();

        // More dice later don't bring the roll back.
        await refresh(brennaWith(4, 2));

        expect(asked()).toEqual([spend(1)]);
    });

    it.each([
        ['a lost reply', 'The connection dropped.'],
        ['a conflict', 'The sheet had changed.'],
    ])('says one that still fits is kept when the rest failed too, after %s', async (how, why) => {
        await chooseDice(2);
        await rollFaces(6, 5);
        await press('Take a short rest');
        if (how === 'a conflict') await refuse(rests()[0], 409, 'stale_version');
        else await drop(rests()[0]);
        await answer(reads()[0], 200, brennaWith(3));
        await replyToDice(undefined, 1);

        expect(rolled()).toEqual(['2d8 + 4 | Rolled 6 and 5, for 15']);

        expect(strips()).toEqual([
            `The rest may already have been taken. ${why} This is what the sheet has now, so check it before resting again. Your roll is kept.Dismiss`,
        ]);

        expect(rests()).toHaveLength(1);
    });

    it('says so when that was also why the rest failed', async () => {
        await chooseDice(2);
        await rollFaces(6, 5);
        await press('Take a short rest');
        await refuse(rests()[0], 409, 'stale_version');
        await answer(reads()[0], 200, brennaWith(1));
        await replyToDice(undefined, 1);

        expect(strips()).toEqual([
            expect.stringMatching(
                /^The rest may already have been taken.* so that roll is gone\.Dismiss$/,
            ),
        ]);
    });

    it('closes a roll whose dice are cut, and no other', async () => {
        const { refresh } = await chooseDice(3);
        await press('I rolled');
        await refresh(brennaWith(3));

        expect(isRolling()).toBe(true);

        await refresh(brennaWith(2, 2));

        expect(isRolling()).toBe(false);

        expect(button('Roll 2d8 + 4')).toBeEnabled();
    });

    it('explains a change that came while the roll covered Rest', async () => {
        const { refresh } = await chooseDice(2);
        rollNext(8, 6, 5);
        await press('Roll 2d8 + 4');
        await refresh(brennaWith(3));
        await replyToDice(undefined, 1);
        await accept();
        await replyToDice(undefined, 1);

        expect(strips()[0]).toContain('Hit dice went from 4 to 3. Your roll is kept.');

        // Opening a roll again is acting on what it says.
        await press('Change 2d8 + 4, rolled 6 and 5');
        await pressRoll('Close');

        expect(strips()).toEqual([]);
    });
});

describe('focus on the web', () => {
    let page: WebPage;
    beforeEach(() => {
        page = mockWebPage();
    });
    afterEach(() => page.restore());

    const focused = () => page.focusedAttribute('aria-label');

    it('goes back to the button that opened the roll, or to Change after accepting', async () => {
        await chooseDice(2);
        await press('I rolled');
        await pressRoll('Close');

        expect(focused()).toBe('I rolled');

        rollNext(8, 6, 5);
        await press('Roll 2d8 + 4');
        await pressRoll('Close');

        expect(focused()).toBe('Roll 2d8 + 4');

        rollNext(8, 6, 5);
        await press('Roll 2d8 + 4');
        await accept();

        expect(focused()).toBe('Change 2d8 + 4, rolled 6 and 5');
    });

    it.each([
        ['Close', 'I rolled'],
        ['Use this roll', 'Change Rogue 1d8, rolled 3'],
    ])("goes back after %s when another pool's roll has gone", async (close, control) => {
        const leaveWizard = await stageWizard();
        await press('I rolled');
        await pressRoll('3');
        await leaveWizard(0);

        expect(isRolling()).toBe(true);

        await pressRoll(close);

        expect(focused()).toBe(control);

        expect(rolled()).toHaveLength(close === 'Close' ? 0 : 1);
    });

    it("stays on a roll's Change when the one above it goes", async () => {
        const leaveWizard = await stageWizard();
        await press('I rolled');
        await pressRoll('3');
        await accept();

        expect(focused()).toBe('Change Rogue 1d8, rolled 3');

        await leaveWizard(0);

        expect(focused()).toBe('Change Rogue 1d8, rolled 3');
    });

    it("isn't lost when the sheet closes the roll, and stays in Play if it's there", async () => {
        const { refresh } = await chooseDice(2, 1440);
        await press('I rolled');
        page.focusOn('[aria-label="First die, not entered, d8"]');
        await refresh(brennaWith(1));

        expect(focused()).toBe('I rolled');

        await press('I rolled');
        page.focusOn('[aria-label="Die, not entered, d8"]');
        await refresh(brennaWith(0, 2));

        expect(page.focusedAttribute('role')).toBe('tab');

        await refresh(brennaWith(2, 3));
        await more(2);
        await press('I rolled');
        page.focusOn('[aria-label="Pact magic"]');
        await refresh(brennaWith(1, 4));

        expect(focused()).toBe('Pact magic');
    });
});

describe('focus on Android', () => {
    let focus: jest.SpyInstance;
    beforeEach(() => {
        jest.replaceProperty(Platform, 'OS', 'android');
        focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    });
    /** The name of the button that was given focus last. */
    const focused = async () => {
        await act(() => jest.advanceTimersByTimeAsync(50));
        const [{ props }] = focus.mock.lastCall;
        const children = [props.children].flat(2).map((child) => child?.props?.children);
        return props.accessibilityLabel ?? children.join('');
    };

    it('goes to the opener, or to Change after accepting', async () => {
        await chooseDice(2);
        await press('I rolled');
        await pressRoll('Close');

        expect(await focused()).toBe('I rolled');

        await rollFaces(6, 5);

        expect(await focused()).toBe('Change 2d8 + 4, rolled 6 and 5');
    });

    it('goes from the total to the first key when the window gets too short to type', async () => {
        await chooseFive();
        await press('I rolled');
        // Focus bubbles to the view around the field, which Jest's events don't do.
        await fireEvent(inRoll().getByLabelText('Total of 5d10').parent!, 'focus');
        await setWindow({ height: 390 });

        expect(inRoll().queryByLabelText('Total of 5d10')).toBeNull();

        expect(await focused()).toBe('1');
    });
});
