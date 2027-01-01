import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

import type { ActiveCondition, ConditionEffect } from '@/api/character-sheet';
import { loadWriteExamples } from '@/test-utils/sheet-fixtures';
import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import {
    answer,
    button,
    choose,
    field,
    holdRequestsInEachTest,
    note,
    openPad,
    pad,
    press,
    requests,
    sheetWith,
    strips,
    tab,
    take7,
    type,
    vitals,
    type Changes,
} from './hit-points-test-helpers';

holdRequestsInEachTest();

/** What Rails answers to 40 damage, from the shared examples. */
const ZERO = loadWriteExamples('hit-points').find(({ name }) =>
    name.startsWith('damage to 0'),
)!.after!;

/** Brenna poisoned and at 0. Rails gives each drop to 0 an Unconscious of its own, with a new id. */
function dropped(unconsciousId: string, lock_version: number) {
    const [unconscious] = ZERO.conditions;
    const withEffect = (condition: ActiveCondition, changes: Partial<ConditionEffect>) => ({
        ...condition,
        effects: [{ ...condition.effects[0], ...changes }],
    });
    const conditions = [
        withEffect({ ...unconscious, key: 'poisoned', name: 'Poisoned' }, { source: 'player' }),
        withEffect(unconscious, { id: unconsciousId }),
    ];
    return { ...ZERO, conditions, lock_version };
}

describe('opening the hit point pad', () => {
    it.each([
        [390, 'bottom-sheet'],
        [820, 'surface-body'],
        [1440, 'surface-body'],
    ])('opens on Damage from the vitals, at %i', async (width, container) => {
        await openPad({}, width);

        expect(screen.getByTestId(container)).toBeOnTheScreen();

        expect(tab('Damage')).toBeSelected();

        expect(note('Brenna has 31/44 hit points, 5 temporary.')).toBeOnTheScreen();

        expect(button('Enter an amount')).toBeDisabled();

        const names = within(pad()).getAllByRole('button', { name: /^\d+ more$/ });

        expect(names.map(({ props }) => props.accessibilityLabel)).toEqual([
            '1 more',
            '2 more',
            '5 more',
            '10 more',
        ]);
    });

    it('keeps the tab and the amount of each across 720 and back', async () => {
        await openPad();
        await type('7');
        await choose('Heal');
        await type('4');
        await choose('Temporary');
        await type('9');
        await setWindow({ width: 390 });

        expect(button('Set 9 temporary')).toBeEnabled();

        await choose('Heal');

        await setWindow({ width: 820 });

        expect(field()).toHaveDisplayValue('4');

        await choose('Damage');

        expect(button('Apply 7 damage')).toBeEnabled();

        await press('Close');

        expect(requests).toEqual([]);
    });
});

describe('before anything is sent', () => {
    const HEX = 'then makes a concentration save for Hex.';

    it.each<[string, Changes, string, string]>([
        [
            'more than the temporary hit points',
            {},
            '7',
            `The 5 temporary hit points take the first 5. Brenna ends on 29/44 with none temporary, ${HEX}`,
        ],
        [
            'less than them',
            {},
            '3',
            `The 5 temporary hit points take it all. Brenna stays on 31/44 with 2 temporary, ${HEX}`,
        ],
        [
            'exactly as many',
            {},
            '5',
            `The 5 temporary hit points take it all. Brenna stays on 31/44 with none temporary, ${HEX}`,
        ],
        [
            'without any, or a spell',
            { hit_points: { temporary: 0 }, concentration: null },
            '7',
            'Brenna ends on 24/44.',
        ],
        [
            'past 0',
            {},
            '40',
            'The 5 temporary hit points take the first 5. Brenna drops to 0/44 with none temporary and falls unconscious. Concentration on Hex ends.',
        ],
        [
            'at 0, with a temporary one',
            { hit_points: { current: 0, temporary: 1 }, concentration: null },
            '9',
            'The 1 temporary hit point takes the first 1. Brenna stays on 0/44 with none temporary.',
        ],
        [
            'with no recorded maximum',
            { hit_points: { maximum: null, temporary: 0 }, concentration: null },
            '7',
            'Brenna ends on 24 hit points.',
        ],
    ])('says what damage will do: %s', async (_case, changes, amount, text) => {
        await openPad(changes);
        await type(amount);

        expect(note(text)).toBeOnTheScreen();

        expect(button(`Apply ${amount} damage`)).toBeEnabled();
    });

    const unconscious = (...sources: ('player' | 'zero_hit_points')[]): Changes => ({
        hit_points: { current: 0, temporary: 0 },
        concentration: null,
        conditions: [
            {
                key: 'unconscious',
                name: 'Unconscious',
                instances: sources.length,
                effects: sources.map((source) => ({
                    id: source,
                    source,
                    source_name: null,
                    ends: { kind: 'by_hand', rounds: null },
                })),
            },
        ],
    });

    it.each<[string, Changes, string, string]>([
        ['below the maximum', {}, '4', 'Brenna ends on 35/44.'],
        ['past the maximum', {}, '20', 'Brenna ends on 44/44, so 7 of the 20 are lost.'],
        ['from 0', unconscious('zero_hit_points'), '4', 'Brenna wakes on 4/44.'],
        [
            'from 0, unconscious for another reason too',
            unconscious('player', 'zero_hit_points'),
            '4',
            'Brenna ends on 4/44.',
        ],
    ])('says what healing will do: %s', async (_case, changes, amount, text) => {
        await openPad(changes);
        await choose('Heal');
        await type(amount);

        expect(note(text)).toBeOnTheScreen();

        expect(button(`Heal ${amount}`)).toBeEnabled();
    });

    it.each<[string, Changes, string, string, string]>([
        [
            'a new amount',
            {},
            '3',
            '3 temporary hit points replace the 5 Brenna has. They never add up.',
            'Set 3 temporary',
        ],
        [
            'the first',
            { hit_points: { temporary: 0 } },
            '10',
            'Brenna gets 10 temporary hit points.',
            'Set 10 temporary',
        ],
        [
            'no amount',
            {},
            '',
            'Brenna has 5 temporary hit points. Enter a new amount, or clear them.',
            'Clear temporary hit points',
        ],
    ])(
        'says what temporary hit points will do: %s',
        async (_case, changes, amount, text, action) => {
            await openPad(changes);
            await choose('Temporary');
            await type(amount);

            expect(note(text)).toBeOnTheScreen();

            expect(button(action)).toBeEnabled();
        },
    );

    const NO_CURRENT = "needs current hit points, and this character's aren't recorded.";

    it.each<[string, Changes, string, string]>([
        ['Damage', {}, '0', 'Enter a whole number from 1 to 999,999.'],
        ['Heal', {}, '2.5', 'Enter a whole number from 1 to 999,999.'],
        ['Temporary', {}, '-1', 'Enter a whole number from 0 to 999,999.'],
        [
            'Damage',
            { hit_points: { current: 0, temporary: 0 } },
            '5',
            'Brenna is already at 0 hit points.',
        ],
        [
            'Heal',
            { hit_points: { current: 44 } },
            '5',
            'Brenna is already at the maximum of 44 hit points.',
        ],
        ['Temporary', {}, '5', 'Brenna already has 5 temporary hit points.'],
        ['Temporary', { hit_points: { temporary: 0 } }, '', 'Brenna has no temporary hit points.'],
        ['Damage', { hit_points: { current: null, maximum: null } }, '5', `Damage ${NO_CURRENT}`],
        ['Heal', { hit_points: { current: null, maximum: null } }, '', `Healing ${NO_CURRENT}`],
        [
            'Heal',
            { hit_points: { maximum: null } },
            '5',
            "Healing needs a maximum, and this character's isn't recorded.",
        ],
    ])('does not apply to %s with %j, "%s"', async (name, changes, amount, text) => {
        await openPad(changes);
        await choose(name);
        await type(amount);
        await fireEvent(field(), 'submitEditing');

        expect(note(text)).toBeOnTheScreen();

        expect(requests).toEqual([]);

        expect(within(pad()).getAllByRole('button').at(-1)).toBeDisabled();
    });

    it('still sets temporary hit points when nothing else is recorded', async () => {
        await openPad({ hit_points: { current: null, maximum: null, temporary: 0 } });
        await choose('Temporary');
        await type('10');
        await press('Set 10 temporary');

        expect(requests[0].body).toEqual({ lock_version: 0, kind: 'set_temporary', amount: 10 });
    });
});

describe('saving', () => {
    it('applies damage once, and shows what Rails answered', async () => {
        await openPad({ concentration: null });
        await type('7');
        await press('Apply 7 damage');
        await fireEvent.press(button('Saving'));

        expect(button('Saving')).toBeDisabled();

        expect(requests.map(({ method, path, body }) => [method, path, body])).toEqual([
            ['POST', 'brenna/hit_points', { lock_version: 0, kind: 'damage', amount: 7 }],
        ]);

        // Not the 29 the pad worked out.
        await answer(
            0,
            200,
            sheetWith({ concentration: null, hit_points: { current: 28, temporary: 0 } }, 1),
        );

        expect(note('Brenna has 28/44 hit points.')).toBeOnTheScreen();

        expect(field()).toHaveDisplayValue('');

        expect(strips()).toEqual([]);

        await press('Close');

        expect(vitals()).toHaveTextContent(/^28\/44 hit points/);
    });

    it('keeps an amount changed while the last one was saving', async () => {
        await openPad();
        await choose('Heal');
        await type('4');
        await fireEvent(field(), 'submitEditing');
        await type('6');
        await answer(0, 200, sheetWith({ hit_points: { current: 35 } }, 1));

        expect(button('Heal 6')).toBeEnabled();
    });

    it('leaves nothing to clear under a second tap on Set temporary', async () => {
        await openPad();
        await choose('Temporary');
        await type('10');
        await press('Set 10 temporary');
        await answer(0, 200, sheetWith({ hit_points: { temporary: 10 } }, 1));

        expect(button('Set 10 temporary')).toBeDisabled();

        expect(note('Brenna already has 10 temporary hit points.')).toBeOnTheScreen();
    });

    it('clears temporary hit points with an amount of 0', async () => {
        await openPad({}, 390);
        await choose('Temporary');
        await press('Clear temporary hit points');

        expect(requests[0].body).toEqual({ lock_version: 0, kind: 'set_temporary', amount: 0 });
    });
});

describe('damage to 0', () => {
    it('opens Heal and says what Rails added and ended, until healing', async () => {
        await openPad();
        await type('40');
        await press('Apply 40 damage');
        await answer(0, 200, ZERO);

        expect(strips()).toEqual([
            'Brenna is at 0 hit points. Unconscious was added, and concentration on Hex ended.',
        ]);

        expect(tab('Heal')).toBeSelected();

        await type('4');

        expect(note("Brenna wakes on 4/44. Hex doesn't come back.")).toBeOnTheScreen();

        // Temporary hit points don't wake anyone.
        await choose('Temporary');
        await type('6');
        await press('Set 6 temporary');
        await answer(1, 200, {
            ...ZERO,
            hit_points: { ...ZERO.hit_points, temporary: 6 },
            lock_version: 2,
        });

        expect(strips()).toHaveLength(1);

        await choose('Heal');

        expect(note("Brenna wakes on 4/44. Hex doesn't come back.")).toBeOnTheScreen();

        await press('Heal 4');
        await answer(
            2,
            200,
            sheetWith({ hit_points: { current: 4, temporary: 6 }, concentration: null }, 3),
        );

        expect(strips()).toEqual([]);

        expect(note('Brenna has 4/44 hit points, 6 temporary.')).toBeOnTheScreen();
    });

    it("doesn't repeat itself when another device heals them and they drop again", async () => {
        const stale = { error: { code: 'stale_version', message: 'The sheet has changed.' } };
        await openPad();
        await type('40');
        await press('Apply 40 damage');
        await answer(0, 200, dropped('first', 1));
        await type('2');
        await press('Heal 2');
        await answer(1, 409, stale);
        await answer(2, 200, sheetWith({ hit_points: { current: 4, temporary: 0 } }, 2));

        expect(strips()).toEqual([expect.stringContaining('2 healing may already be applied.')]);

        await press('Dismiss');
        await type('2');
        await press('Heal 2');
        await answer(3, 409, stale);
        await answer(4, 200, dropped('second', 4));

        expect(strips()).toEqual([expect.stringContaining('2 healing may already be applied.')]);
    });

    it("doesn't repeat itself when it only hears of the second drop", async () => {
        await openPad();
        await type('40');
        await press('Apply 40 damage');
        await answer(0, 200, dropped('first', 1));
        await choose('Temporary');
        await type('6');
        await press('Set 6 temporary');
        await answer(1, 409, {
            error: { code: 'stale_version', message: 'The sheet has changed.' },
        });
        await answer(2, 200, dropped('second', 3));

        expect(strips()).not.toContainEqual(expect.stringContaining('is at 0 hit points.'));
    });

    it('opens Heal even if the player has changed tab since', async () => {
        await openPad();
        await type('40');
        await press('Apply 40 damage');
        await choose('Temporary');
        await answer(0, 200, ZERO);

        expect(tab('Heal')).toBeSelected();
    });

    it('leaves out concentration when there was none', async () => {
        await openPad({ concentration: null });
        await type('40');
        await press('Apply 40 damage');
        await answer(0, 200, ZERO);

        expect(strips()).toEqual(['Brenna is at 0 hit points. Unconscious was added.']);
    });
});

describe('the save reminder', () => {
    it.each([
        ['7', 'DC 10. Brenna took 7 damage, and half of it is under 10.'],
        ['24', 'DC 12. Brenna took 24 damage, and half of it is 12.'],
        ['27', 'DC 13. Brenna took 27 damage, and half of it, rounded down, is 13.'],
    ])('replaces the pad after %s damage', async (amount, reason) => {
        await openPad();
        await type(amount);
        await press(`Apply ${amount} damage`);

        expect(screen.queryByText(/^DC/)).toBeNull();

        await answer(0, 200, sheetWith({ hit_points: { current: 9, temporary: 0 } }, 1));

        expect(pad()).toHaveAccessibleName('Concentration save');

        expect(note(`${reason} The Constitution save is +2.`)).toBeOnTheScreen();

        expect(note('Roll at the table. A failed save ends Hex.')).toBeOnTheScreen();

        expect(within(pad()).queryByRole('tab')).toBeNull();
    });

    it('goes back to the pad and sends nothing when the spell is kept', async () => {
        await openPad();
        await take7();
        // It survives a resize, as an amount does.
        await setWindow({ width: 390 });
        await press('Keep Hex');

        expect(note('Brenna has 29/44 hit points.')).toBeOnTheScreen();

        expect(requests).toHaveLength(1);
    });

    it('closes without ending the spell', async () => {
        await openPad();
        await take7();
        await press('Close');

        expect(screen.queryByLabelText('Concentration save')).toBeNull();

        expect(screen.getByRole('button', { name: /^Concentrating: Hex/ })).toBeOnTheScreen();

        expect(requests).toHaveLength(1);
    });

    it('ends the spell it names, once', async () => {
        await openPad();
        await take7();
        await press('End concentration');
        await press('Ending');

        expect(requests.slice(1).map(({ path, body }) => [path, body])).toEqual([
            [
                'brenna/status',
                { lock_version: 1, kind: 'end_concentration', effect_id: 'brenna-effect-hex' },
            ],
        ]);

        await answer(
            1,
            200,
            sheetWith({ hit_points: { current: 29, temporary: 0 }, concentration: null }, 2),
        );

        expect(note('Brenna has 29/44 hit points.')).toBeOnTheScreen();
    });

    it('goes when another spell has replaced the one it names', async () => {
        await openPad();
        await take7();
        await press('End concentration');
        await answer(1, 409, { error: { code: 'stale_version' } });
        const concentration = { effect_id: 'new', name: 'Fly', spell_path_id: null };
        await answer(2, 200, sheetWith({ concentration }, 5));

        expect(pad()).toHaveAccessibleName('Hit points');

        expect(requests).toHaveLength(3);
    });

    it("says why the spell didn't end, and can end it again", async () => {
        await openPad();
        await take7();
        await press('End concentration');
        await act(() => requests[1].drop());
        await answer(2, 200, sheetWith({ hit_points: { current: 29, temporary: 0 } }, 1));

        expect(strips()).toEqual(['Hex may not have ended. The connection dropped.']);

        await press('End concentration');

        expect(strips()).toEqual([]);

        expect(requests[3].body).toMatchObject({ effect_id: 'brenna-effect-hex' });

        await answer(3, 422, { error: { code: 'invalid_input', message: 'That has ended.' } });

        expect(strips()).toEqual(["Hex didn't end. That has ended."]);
    });

    it('shortens the button for a long name', async () => {
        const concentration = {
            effect_id: 'long',
            name: 'Protection from evil and good',
            spell_path_id: null,
        };
        await openPad({ concentration });
        await type('7');
        await press('Apply 7 damage');
        await answer(0, 200, sheetWith({ concentration }, 1));

        expect(button('Keep concentrating')).toBeOnTheScreen();
    });
});

/** Whether some of the elements given to a component as children have just this text. */
function hasText(children: ReactNode, text: string): boolean {
    return Children.toArray(children).some(
        (child) =>
            child === text ||
            (isValidElement<{ children?: ReactNode }>(child) &&
                hasText(child.props.children, text)),
    );
}

describe('focus on the web', () => {
    it('goes to Keep when the reminder comes, and into the pad when it goes', async () => {
        const page = mockWebPage();
        try {
            await openPad();
            await take7();

            const focused = page.focus.mock.contexts.at(-1) as unknown as ReactElement<{
                children?: ReactNode;
            }>;

            expect(hasText(focused.props.children, 'Keep Hex')).toBe(true);

            await press('Keep Hex');

            expect(page.focusedAttribute('aria-label')).toBe('1 more');
        } finally {
            page.restore();
        }
    });
});
