import { fireEvent, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';

import type { LongRestPreview, ShortRestPreview } from '@/api/character-sheet-writes';
import { texts } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import {
    ALARRA_LONG,
    BOTH_SPENT,
    button,
    choose,
    DEFAULT_SPLIT,
    drop,
    ESTIMATE,
    example,
    EXHAUSTED,
    FED,
    holdRequestsInEachTest,
    inPad,
    isOpen,
    openLongRest,
    openRest,
    OTHER_SPLIT,
    pick,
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
const ROGUE = 'vesper-res-rogue-hit-dice';
const WIZARD = 'vesper-res-wizard-hit-dice';
/** Some dice as they're sent before anyone has rolled them. */
const unrolled = (resource_id: string, count: number) => ({
    resource_id,
    count,
    faces: null,
    total: null,
});

describe('opening Rest', () => {
    it.each([
        [390, 'pushed-screen', true],
        [820, 'surface-body', false],
        [1440, 'surface-body', false],
    ])('starts on Short rest, at %i', async (width, container, showsHitPoints) => {
        await openRest(sheetWith('brenna'), width);

        expect(screen.getByTestId(container)).toBeOnTheScreen();

        expect(inPad().getByRole('heading', { name: 'Rest' })).toBeOnTheScreen();

        expect(inPad().getByText('Brenna Duskhollow')).toBeOnTheScreen();

        expect(inPad().getByRole('tab', { selected: true })).toHaveAccessibleName('Short rest');

        expect(inPad().queryAllByText('31/44 hit points, 5 temporary')).toHaveLength(
            showsHitPoints ? 1 : 0,
        );

        expect(requests.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
            {
                method: 'POST',
                path: 'brenna/rest/preview',
                body: { lock_version: 0, length: 'short', hit_dice: [] },
            },
        ]);
    });

    it("keeps a phone's hit points in a short window", async () => {
        await openRest(sheetWith('thorn', { hit_points: { current: 0 } }), 660);

        const meter = () =>
            inPad().queryAllByTestId('hit-point-segment', { includeHiddenElements: true });

        expect(meter()).toHaveLength(10);

        await setWindow({ width: 660, height: 411 });

        expect(inPad().getByText('0/72 hit points')).toBeOnTheScreen();

        // The meter would take a line from the rest itself.
        expect(meter()).toEqual([]);
    });

    it('takes less room in a short window at large text', async () => {
        await openRest(sheetWith('brenna', { exhaustion_level: 2 }), 840);
        await choose('Long rest');
        await reply(previewOf(EXHAUSTED));

        expect(button('Answer food and drink first')).toBeDisabled();

        await setWindow({ width: 840, height: 360, fontScale: 2 });
        const tabs = inPad().getAllByRole('tab');

        expect(tabs.map((tab) => texts(tab).join())).toEqual(['Short', 'Long']);

        // So that both fit beside the title, in the 224 points left there.
        const widths = tabs.map((tab) => Number(StyleSheet.flatten(tab.props.style).flexBasis));

        expect(widths[0] + widths[1]).toBeLessThan(224 - 5);

        expect(button('Answer food and drink')).toBeDisabled();
    });

    it.each([
        [390, 'Back'],
        [820, 'Close'],
    ])('closes at %i without resting', async (width, close) => {
        await openRest(sheetWith('brenna'), width);
        await reply(withoutDice());
        await press('One more');
        await press(close);

        expect(isOpen()).toBe(false);

        expect(rests()).toEqual([]);
    });

    it('keeps every choice across 720 and back', async () => {
        await openRest(sheetWith('vesper', { ...BOTH_SPENT, exhaustion_level: 1 }));
        await pick(/^Wizard/);
        await press('One more');
        await choose('Long rest');
        await reply({ ...previewOf(DEFAULT_SPLIT), needs: ['food_and_drink'] });
        await press('Recover one less of Rogue hit dice');
        await pick('No');
        await reply(previewOf(OTHER_SPLIT));

        for (const width of [390, 1024]) {
            await setWindow({ width });

            expect(inPad().getByRole('tab', { selected: true })).toHaveAccessibleName('Long rest');

            expect(inPad().getByRole('radio', { checked: true })).toHaveAccessibleName('No');

            expect(rows()).toContainEqual(expect.stringMatching(/^Rogue hit dice .* 0 → 1$/));
        }

        await choose('Short rest');

        expect(inPad().getByRole('radio', { checked: true })).toHaveAccessibleName(/^Wizard/);

        expect(button('Roll or enter 1 hit die')).toBeDisabled();
    });

    it('keeps its scroll place across 720', async () => {
        const moves: number[] = [];
        jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(function (
            this: { props: { testID?: string } },
            options,
        ) {
            if (this.props.testID === 'surface-body') moves.push((options as { y: number }).y);
        });
        /** Gives the body a size, as layout does. */
        const layOut = async (width: number, height: number, content: number) => {
            const body = screen.getByTestId('surface-body');
            await fireEvent(body, 'layout', { nativeEvent: { layout: { width, height } } });
            await fireEvent(body, 'contentSizeChange', width, content);
        };
        await openRest(sheetWith('brenna'), 390);
        await reply(withoutDice());
        await layOut(390, 400, 900);
        await fireEvent(screen.getByTestId('surface-body'), 'scroll', {
            nativeEvent: {
                contentOffset: { y: 250 },
                contentSize: { height: 900 },
                layoutMeasurement: { width: 390, height: 400 },
            },
        });
        await setWindow({ width: 820 });
        await layOut(820, 300, 500);

        // Half way down what there is to scroll, as before.
        expect(moves).toEqual([100]);
    });
});

describe('spending hit dice', () => {
    it('counts from 0 to what is left, and explains the estimate', async () => {
        await openRest();
        await reply(withoutDice());

        expect(inPad().getByText('4 of 6 left')).toBeOnTheScreen();

        expect(button('One less')).toBeDisabled();

        await press('One more');
        await press('One more');

        expect(previews().at(-1)!.body).toEqual({
            lock_version: 0,
            length: 'short',
            hit_dice: [unrolled(DICE, 2)],
        });

        await reply(previewOf(ESTIMATE));

        expect(
            inPad().getByText(
                '2d8 + 4, because each die adds the Constitution modifier. The average, 13, would reach 44.',
            ),
        ).toBeOnTheScreen();

        expect(button('Roll or enter 2 hit dice')).toBeDisabled();

        await press('One more');
        await press('One more');

        expect(button('One more')).toBeDisabled();

        expect(button('Roll or enter 4 hit dice')).toBeDisabled();
    });

    it.each([
        [0, '2d8, and a Constitution modifier of 0 adds nothing. The average, 9, would reach 40.'],
        [
            -1,
            '2d8 − 2, because each die takes off the Constitution modifier. The average, 9, would reach 40.',
        ],
    ])('explains a Constitution modifier of %i', async (modifier, text) => {
        await openRest();
        await press('One more');
        await press('One more');
        const estimate = previewOf(ESTIMATE) as ShortRestPreview;
        const [pool] = estimate.spending.pools;
        const [spend] = estimate.spending.spends;
        await reply({
            ...estimate,
            changes: estimate.changes.map((row) =>
                row.kind === 'hit_points' ? { ...row, after: 40 } : row,
            ),
            spending: {
                pools: [{ ...pool, modifier }],
                spends: [{ ...spend, modifier: 2 * modifier, healing: 9 }],
            },
        });

        expect(inPad().getByText(text)).toBeOnTheScreen();
    });

    it('spends from the pool the player picks, and remembers the other', async () => {
        await openRest(sheetWith('vesper'));
        const { spending } = previewOf(
            "a short rest can spend from both of Vesper's pools",
        ) as ShortRestPreview;
        await reply({
            ...withoutDice(),
            changes: [],
            spending: { ...spending, spends: [] },
        });

        expect(
            inPad()
                .getAllByRole('radio')
                .map((radio) => texts(radio)),
        ).toEqual([
            ['Wizard d6', '3 of 5 left'],
            ['Rogue d8', '2 of 2 left'],
        ]);

        await press('One more');
        await pick(/^Rogue/);

        expect(button('One less')).toBeDisabled();

        await press('One more');
        await press('One more');

        expect(button('One more')).toBeDisabled();

        expect(previews().at(-1)!.body).toEqual({
            lock_version: 0,
            length: 'short',
            hit_dice: [unrolled(WIZARD, 1), unrolled(ROGUE, 2)],
        });

        expect(button('Roll or enter 3 hit dice')).toBeDisabled();
    });

    it("can't spend dice that are gone or whose size isn't recorded", async () => {
        await openRest(sheetWith('brenna', { resources: { [DICE]: { current: 0 } } }));
        await reply(withoutDice());

        expect(inPad().getByText('No hit dice left to spend.')).toBeOnTheScreen();

        expect(button('One more')).toBeDisabled();

        await press('Close');
        await openRest();
        const preview = withoutDice();
        preview.spending.pools[0].die = null;
        await reply(preview);

        expect(
            inPad().getByText("The size of this die isn't recorded, so it can't be spent."),
        ).toBeOnTheScreen();

        expect(button('One more')).toBeDisabled();
    });
});

describe('what a rest changes', () => {
    it('lists changes, what ends, then what stays', async () => {
        await openRest();
        await press('One more');
        await press('One more');
        await reply(previewOf(ESTIMATE));

        const shortRest = [
            'Pact magic | The 3rd-level slot spent | 1 → 2',
            'Hit points | Whatever the hit dice roll | 31 → 44',
            'Hit dice | 2 spent to heal | 4 → 2',
            "Hex | Concentration, 8 hours at 3rd level. An hour's rest doesn't reach it. | Active",
            'Ring of spell storing | Refilled by casting into it, never by resting | 3 of 5',
        ];

        expect(rows()).toEqual(shortRest);

        expect(inPad().getByText('Not on a short rest')).toBeOnTheScreen();

        await choose('Long rest');

        expect(rows()).toEqual([]);

        await reply(previewOf(FED));

        expect(rows().slice(-3)).toEqual([
            'Exhaustion | One level lower with food and drink | 2 → 1',
            'Hex | Concentration, 8 hours at 3rd level | Ends',
            'Ring of spell storing | Refilled by casting into it, never by resting | 3 of 5',
        ]);

        expect(inPad().getByText('Not on this rest')).toBeOnTheScreen();

        expect(inPad().getByText('8 hours')).toBeOnTheScreen();
    });

    it('says when nothing would change', async () => {
        await openRest(sheetWith('thorn'));
        await reply({ ...withoutDice(), changes: [], unchanged: [] });

        expect(inPad().getByText('Nothing changes.')).toBeOnTheScreen();

        expect(button('Take a short rest')).toBeEnabled();
    });

    it('reminds those who prepare spells, after a long rest only', async () => {
        await openLongRest(ALARRA_LONG);

        expect(
            inPad().getByText('A cleric can change them after a long rest. 11 of 11 now.'),
        ).toBeOnTheScreen();

        expect(inPad().queryByRole('button', { name: 'Change' })).toBeNull();

        await choose('Short rest');

        expect(inPad().queryByText('After waking')).toBeNull();
    });

    it('has no reminder for someone who never prepares', async () => {
        await openLongRest(EXHAUSTED);

        expect(inPad().queryByText('After waking')).toBeNull();
    });
});

describe('splitting recovered hit dice', () => {
    const splitRows = () => rows().filter((row) => row.includes('hit dice'));
    const step = (change: 'less' | 'more', pool: string) =>
        button(`Recover one ${change} of ${pool} hit dice`);

    it('starts on what Rails proposes, and moves a die from one pool to the other', async () => {
        await openLongRest(DEFAULT_SPLIT);

        expect(previews().at(-1)!.body).toEqual({
            lock_version: 0,
            length: 'long',
            recovery: null,
            ate_and_drank: null,
        });

        expect(
            inPad().getByText(
                '3 hit dice come back in all. Taking one from a pool gives it to the other.',
            ),
        ).toBeOnTheScreen();

        expect(step('more', 'Rogue')).toBeDisabled();

        expect(step('less', 'Wizard')).toBeDisabled();

        await fireEvent.press(step('less', 'Rogue'));

        expect(previews().at(-1)!.body).toEqual(example(OTHER_SPLIT).request.body);

        // The numbers move at once, and the rest waits for Rails.
        expect(splitRows()).toEqual([
            expect.stringMatching(/0 → 1$/),
            expect.stringMatching(/3 → 5$/),
        ]);

        expect(button('Working out the rest')).toBeDisabled();

        await reply(previewOf(OTHER_SPLIT));
        await press('Take a long rest');

        expect(rests()[0].body).toEqual(example(OTHER_SPLIT).request.body);
    });

    it("keeps Rails' own result while something else is being saved", async () => {
        const view = await openRest(example(DEFAULT_SPLIT).before, 1440);
        await choose('Long rest');
        const preview = previewOf(DEFAULT_SPLIT) as LongRestPreview;
        // Not what the app's own sum would give.
        const changes = preview.changes.map((row) =>
            row.resource_id === ROGUE ? { ...row, after: 9 } : row,
        );
        await reply({ ...preview, changes });
        await fireEvent(
            screen.getByRole('adjustable', { name: 'Portent' }),
            'accessibilityAction',
            { nativeEvent: { actionName: 'decrement' } },
        );

        expect(button('Working out the rest')).toBeDisabled();

        expect(splitRows()[0]).toMatch(/0 → 9$/);

        // The next preview is for the new version, and hasn't come yet.
        await view.refresh({ ...example(DEFAULT_SPLIT).before, lock_version: 1 });

        expect(splitRows()[0]).toMatch(/0 → 9$/);
    });

    it('keeps the stepper of a pool that gets nothing', async () => {
        await openRest(example(OTHER_SPLIT).before);
        await choose('Long rest');
        const other = previewOf(OTHER_SPLIT) as LongRestPreview;
        await reply({
            ...other,
            changes: other.changes.map((row) =>
                row.resource_id === ROGUE ? { ...row, after: row.before } : row,
            ),
            recovery: {
                ...other.recovery,
                pools: other.recovery.pools.map((pool) =>
                    pool.resource_id === ROGUE
                        ? { ...pool, recovered: 0 }
                        : { ...pool, missing: 3, recovered: 3 },
                ),
            },
        });

        expect(splitRows()[0]).toMatch(/0 → 0$/);

        expect(step('less', 'Rogue')).toBeDisabled();

        expect(step('more', 'Rogue')).toBeEnabled();
    });

    it('has no steppers when there is nothing to choose', async () => {
        await openLongRest(ALARRA_LONG);

        expect(rows()).toContain('Hit dice | Up to half of 7, rounded down, so 3 | 5 → 7');

        expect(inPad().queryByRole('button', { name: /^Recover/ })).toBeNull();

        expect(inPad().queryByText(/come back in all/)).toBeNull();
    });
});

describe('food and drink', () => {
    it.each([
        ['Yes', true],
        ['No', false],
    ])('waits for an answer, then sends %s', async (answer, sent) => {
        await openLongRest(EXHAUSTED);

        expect(
            inPad().getByText(
                'Did Brenna have enough of both today? With them, a long rest lowers exhaustion by one level.',
            ),
        ).toBeOnTheScreen();

        expect(inPad().queryByRole('radio', { checked: true })).toBeNull();

        expect(button('Answer food and drink first')).toBeDisabled();

        await pick(answer);

        expect(previews().at(-1)!.body).toMatchObject({ ate_and_drank: sent });

        await reply({ ...previewOf(FED) });
        await press('Take a long rest');

        expect(rests()[0].body).toEqual({
            lock_version: 0,
            length: 'long',
            recovery: null,
            ate_and_drank: sent,
        });
    });

    it("isn't asked of someone who isn't exhausted", async () => {
        await openLongRest(ALARRA_LONG);

        expect(inPad().queryByText('Food and drink')).toBeNull();
    });
});

it('explains that a long rest needs 1 hit point', async () => {
    const { before, response } = example('a long rest needs at least 1 hit point');
    const { code, message } = response.body!.error as { code: string; message: string };
    await openRest(before);
    await choose('Long rest');
    await refuse(previews().at(-1)!, 422, code, message);

    expect(strips()).toEqual([
        "This rest can't be taken. A long rest needs at least 1 hit point at the start.",
    ]);

    expect(rows()).toEqual([]);

    expect(button('Take a long rest')).toBeDisabled();
});

describe('a preview that is late or fails', () => {
    it('never shows or confirms an older count', async () => {
        await openRest();
        await reply(withoutDice());
        await press('One more');
        const older = previews().at(-1)!;
        await press('One less');
        await older.respond(200, previewOf(ESTIMATE));

        expect(rows()).not.toContain('Hit dice | 2 spent to heal | 4 → 2');

        expect(button('Working out the rest')).toBeDisabled();

        await reply(withoutDice());
        await press('Take a short rest');

        expect(rests()[0].body).toEqual({ lock_version: 0, length: 'short', hit_dice: [] });
    });

    it('never shows or confirms the other length', async () => {
        await openRest(sheetWith('alarra'));
        const short = previews().at(-1)!;
        await choose('Long rest');
        await short.respond(200, withoutDice());

        expect(rows()).toEqual([]);

        expect(button('Working out the rest')).toBeDisabled();

        await reply(previewOf(ALARRA_LONG));
        await press('Take a long rest');

        expect(rests()[0].body).toMatchObject({ length: 'long' });
    });

    it('says so and tries again when asked, keeping the choices', async () => {
        await openRest();
        await reply(withoutDice());
        await press('One more');
        await press('One more');
        await drop(previews().at(-1)!);

        expect(strips()).toEqual([
            "Couldn't work out this rest. Check the connection, then try again.Try again",
        ]);

        expect(rows()).toEqual([]);

        const sent = previews().length;
        await press('Try again');

        expect(previews()).toHaveLength(sent + 1);

        await reply(previewOf(ESTIMATE));

        expect(strips()).toEqual([]);

        expect(button('Roll or enter 2 hit dice')).toBeDisabled();
    });

    it("can't be confirmed after it fails", async () => {
        await openRest();
        await drop(previews().at(-1)!);

        expect(button('Take a short rest')).toBeDisabled();
    });

    it('fetches the sheet when Rails has a newer one, then asks again', async () => {
        await openRest();
        await refuse(previews().at(-1)!, 409, 'stale_version');

        expect(button('Working out the rest')).toBeDisabled();

        expect(reads()).toHaveLength(1);

        await reads()[0].respond(200, sheetWith('brenna', {}, 3));
        await reply(withoutDice(3));
        await press('Take a short rest');

        expect(rests()[0].body).toMatchObject({ lock_version: 3 });
    });
});
