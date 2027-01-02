import { act, fireEvent, screen, within } from '@testing-library/react-native';

import conditions from '../../../../../../contracts/character-sheet/catalog/conditions.json';

import type { ActiveCondition, CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { activeCondition } from '@/test-utils/active-condition';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { texts } from '@/test-utils/sheet-queries';
import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import { ending, focus, openStatus, rounds, sheetWith, status } from './test-helpers';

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
const SPIDER_POISONED: ActiveCondition = {
    ...POISONED,
    effects: [
        {
            id: 'spider',
            source: 'other',
            source_name: 'Giant spider',
            ends: { kind: 'long_rest', rounds: null },
        },
    ],
};
const TWICE_POISONED = {
    ...POISONED,
    instances: 2,
    effects: [...POISONED.effects, ...SPIDER_POISONED.effects],
};
const AUTOMATIC_UNCONSCIOUS: ActiveCondition = {
    key: 'unconscious',
    name: 'Unconscious',
    instances: 1,
    effects: [
        {
            id: 'zero',
            source: 'zero_hit_points',
            source_name: null,
            ends: { kind: 'automatic', rounds: null },
        },
    ],
};

/** A button in Status, or on the sheet before that's open. */
const button = (name: string | RegExp) =>
    (screen.queryByLabelText('Status', { exact: true }) ? status() : screen).getByRole('button', {
        name,
    });
const press = async (name: string | RegExp) => fireEvent.press(button(name));
const choose = async (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const inspiration = () => button(/^Inspiration Spend/);
const hasInspiration = () => inspiration().props.accessibilityState.selected;
const isOn = (name: string) => button(name).props.accessibilityState.selected;
/** The name of each group of end choices. */
const endChoices = () =>
    screen.queryAllByLabelText(/^When .* ends$/).map(({ props }) => props['aria-label']);
/** What each row of the active conditions says, without its controls. */
const rows = () => screen.queryAllByTestId('condition-effect').map((row) => texts(row).join(' | '));

/** Answers a change with the sheet it leads to, one version on. */
const save = (index: number, changes: Partial<CharacterSheet>) =>
    act(() => {
        const { lock_version } = requests[index].body as { lock_version: number };
        return requests[index].respond(200, sheetWith(changes, lock_version + 1));
    });

describe('what Status shows', () => {
    it.each([
        [390, 'bottom-sheet-body'],
        [820, 'surface-body'],
        [1440, 'surface-body'],
    ])('has every control in order, with no condition active, at %i', async (width, body) => {
        await openStatus({}, width);
        const controls = within(screen.getByTestId(body))
            .getAllByRole('button')
            .map((control) => control.props.accessibilityLabel ?? texts(control).join(' '));
        const expected = [
            'Inspiration Spend it for advantage on an attack, save or check',
            ...conditions.map(({ name }) => name),
            'Custom condition',
            'End concentration',
            'Lower exhaustion',
            'Raise exhaustion',
        ];

        expect(controls).toEqual(expected);

        expect(endChoices()).toEqual([]);
    });

    it('names the conditions that would end the spell', async () => {
        await openStatus();

        expect(
            status().getByText(
                'Concentrating on Hex. Incapacitated, Paralyzed, Petrified, Stunned or Unconscious would end it.',
            ),
        ).toBeOnTheScreen();
    });

    it('has a row for each effect once there are several, oldest first', async () => {
        const slowed = ending(activeCondition('slowed', 'Slowed'), {
            kind: 'any_rest',
            rounds: null,
        });
        await openStatus({
            conditions: [
                {
                    ...TWICE_POISONED,
                    effects: [ending(POISONED, rounds(2)).effects[0], ...SPIDER_POISONED.effects],
                },
                slowed,
            ],
        });

        expect(rows()).toEqual([
            'Poisoned | 2 rounds left | Count down',
            'Poisoned | Giant spider, until a long rest',
            'Slowed | Until any rest',
        ]);

        expect(status().queryAllByRole('button', { expanded: false })).toHaveLength(2);
    });

    it.each([
        [ending(POISONED, rounds(1)).effects[0], '1 round left'],
        [POISONED.effects[0], 'Until you end it'],
        [{ ...SPIDER_POISONED.effects[0], source_name: null }, 'Until a long rest'],
        [
            { ...SPIDER_POISONED.effects[0], ends: { kind: 'by_hand', rounds: null } } as const,
            'Giant spider',
        ],
        [
            { ...SPIDER_POISONED.effects[0], ends: { kind: 'automatic', rounds: null } } as const,
            'Giant spider, until it ends on its own',
        ],
    ])('says how an effect ends (%#)', async (effect, line) => {
        await openStatus({
            conditions: [{ ...POISONED, effects: [effect] }, AUTOMATIC_UNCONSCIOUS],
        });

        expect(texts(screen.getAllByTestId('condition-effect')[0])).toContain(line);
    });

    it('holds on to the automatic Unconscious, and says why', async () => {
        await openStatus({ conditions: [AUTOMATIC_UNCONSCIOUS], concentration: null });

        expect(rows()).toEqual(['Unconscious | Stays until hit points rise above 0']);

        expect(isOn('Unconscious')).toBe(true);

        expect(button('Unconscious')).toBeDisabled();

        await press('Unconscious');

        expect(requests).toEqual([]);
    });
});

describe('inspiration and exhaustion', () => {
    it('spends inspiration at once, and its mark goes when Rails has it', async () => {
        await openStatus();

        expect(hasInspiration()).toBe(true);

        await fireEvent.press(inspiration());

        expect(hasInspiration()).toBe(false);

        expect(screen.getByText('Inspired')).toBeOnTheScreen();

        expect(requests).toEqual([
            expect.objectContaining({
                method: 'PATCH',
                path: 'brenna/status',
                body: { lock_version: 0, kind: 'set_inspiration', inspiration: false },
            }),
        ]);

        await save(0, { inspiration: false });

        expect(hasInspiration()).toBe(false);

        expect(screen.queryByText('Inspired')).toBeNull();

        await fireEvent.press(inspiration());

        expect(requests[1].body).toEqual({
            lock_version: 1,
            kind: 'set_inspiration',
            inspiration: true,
        });
    });

    it('tells a browser that inspiration is a button that stays pressed', async () => {
        const page = mockWebPage();
        await openStatus();

        expect(inspiration().props['aria-pressed']).toBe(true);

        page.restore();
    });

    it('counts on from the level being saved, and stops at 6 and 0', async () => {
        await openStatus({ exhaustion_level: 4 });
        await press('Raise exhaustion');
        await press('Raise exhaustion');

        expect(status().getByText('6')).toBeOnTheScreen();

        expect(button('Raise exhaustion')).toBeDisabled();

        await save(0, { exhaustion_level: 5 });

        expect(status().getByText('6')).toBeOnTheScreen();

        await save(1, { exhaustion_level: 6 });

        expect(requests.map(({ body }) => (body as { level: number }).level)).toEqual([5, 6]);
    });

    it('cannot go below none', async () => {
        await openStatus();

        expect(button('Lower exhaustion')).toBeDisabled();
    });
});

describe('the grid', () => {
    it('adds a condition by hand, then offers its end choices, then removes it', async () => {
        await openStatus();
        await press('Poisoned');

        expect(isOn('Poisoned')).toBe(true);

        // It has no id to remove yet.
        await press('Poisoned');

        expect(requests).toHaveLength(1);

        expect(requests[0].body).toEqual({
            lock_version: 0,
            kind: 'add_condition',
            key: 'poisoned',
            ends: { kind: 'by_hand', rounds: null },
        });

        await save(0, { conditions: [POISONED] });

        expect(endChoices()).toEqual(['When Poisoned ends']);

        expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName('By hand');

        expect(rows()).toEqual([]);

        await press('Poisoned');

        expect(isOn('Poisoned')).toBe(false);

        expect(requests[1].body).toEqual({
            lock_version: 1,
            kind: 'remove_condition',
            effect_id: 'effect-poisoned',
        });
    });

    it('opens the row of a condition added beside others', async () => {
        const prone = activeCondition('prone', 'Prone');
        await openStatus({ conditions: [POISONED] });
        await press('Prone');
        await save(0, { conditions: [POISONED, prone] });

        expect(rows()).toHaveLength(2);

        expect(endChoices()).toEqual(['When Prone ends']);

        // One row at a time.
        await press(/^Poisoned /);

        expect(endChoices()).toEqual(['When Poisoned ends']);

        await press(/^Poisoned /);

        expect(endChoices()).toEqual([]);
    });

    it('removes a separate Unconscious at 0 hit points, and keeps the automatic one', async () => {
        const own = activeCondition('unconscious', 'Unconscious').effects[0];
        const both = { ...AUTOMATIC_UNCONSCIOUS, effects: [...AUTOMATIC_UNCONSCIOUS.effects, own] };
        await openStatus({ conditions: [both] });
        await press('Unconscious');

        expect(requests.map(({ body }) => body)).toEqual([
            { lock_version: 0, kind: 'remove_condition', effect_id: 'effect-unconscious' },
        ]);

        expect(isOn('Unconscious')).toBe(true);

        expect(button('Unconscious')).toBeDisabled();

        expect(rows()).toEqual(['Unconscious | Stays until hit points rise above 0']);
    });

    it("removes only the player's own, and holds the button on until the other ends", async () => {
        await openStatus({ conditions: [TWICE_POISONED] });

        expect(button('Poisoned')).toBeEnabled();

        await press('Poisoned');

        expect(requests[0].body).toEqual({
            lock_version: 0,
            kind: 'remove_condition',
            effect_id: 'effect-poisoned',
        });

        await save(0, { conditions: [SPIDER_POISONED] });

        expect(isOn('Poisoned')).toBe(true);

        expect(button('Poisoned')).toBeDisabled();

        expect(rows()).toEqual(['Poisoned | Giant spider, until a long rest']);

        expect(endChoices()).toEqual([]);
    });
});

describe('when a condition ends', () => {
    it.each([
        ['Rounds', rounds(1), POISONED],
        ['Any rest', { kind: 'any_rest', rounds: null }, POISONED],
        ['Long rest', { kind: 'long_rest', rounds: null }, POISONED],
        ['By hand', { kind: 'by_hand', rounds: null }, ending(POISONED, rounds(3))],
    ])('saves the choice of %s', async (label, ends, before) => {
        await openStatus({ conditions: [before] });
        await choose(label);

        expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName(label);

        expect(requests.map(({ body }) => body)).toEqual([
            { lock_version: 0, kind: 'set_condition_end', effect_id: 'effect-poisoned', ends },
        ]);
    });

    it('changes the number of rounds, never below 1', async () => {
        await openStatus({ conditions: [ending(POISONED, rounds(1))] });

        expect(button('One round less')).toBeDisabled();

        await press('One round more');
        await press('One round more');

        expect(status().getByText('3')).toBeOnTheScreen();

        await save(0, { conditions: [ending(POISONED, rounds(2))] });

        expect(status().getByText('3')).toBeOnTheScreen();

        // From the version that the first tap was made on, which the writer moves on past that save.
        expect(requests.map(({ body }) => body)).toEqual([
            expect.objectContaining({ lock_version: 0, ends: rounds(2) }),
            expect.objectContaining({ lock_version: 1, ends: rounds(3) }),
        ]);
    });

    it.each([
        ['alone', [ending(POISONED, rounds(2))]],
        ['in a row', [ending(POISONED, rounds(2)), activeCondition('prone', 'Prone')]],
    ])('counts down %s, and goes on the last round', async (_where, active) => {
        const [, ...others] = active;
        await openStatus({ conditions: active });
        await press('Count down Poisoned');

        expect(texts(screen.getByLabelText('Status', { exact: true })).join(' ')).toMatch(/\b1\b/);

        // From what's shown, like the steppers, though the first round isn't saved yet.
        await press('Count down Poisoned');

        expect(isOn('Poisoned')).toBe(false);

        await save(0, { conditions: [ending(POISONED, rounds(1)), ...others] });

        expect(isOn('Poisoned')).toBe(false);

        await save(1, { conditions: others });

        const effect_id = 'effect-poisoned';

        expect(requests.map(({ body }) => body)).toEqual([
            { lock_version: 0, kind: 'set_condition_end', effect_id, ends: rounds(1) },
            { lock_version: 1, kind: 'remove_condition', effect_id },
        ]);

        expect(screen.queryByRole('button', { name: 'Count down Poisoned' })).toBeNull();
    });

    it('sets and counts down a custom condition in its row, and removes it', async () => {
        const slowed = activeCondition('91', 'Slowed');
        const effect_id = 'effect-91';
        await openStatus({ conditions: [slowed] });
        await press(/^Slowed /);
        await choose('Rounds');
        await press('One round more');
        await save(0, { conditions: [ending(slowed, rounds(1))] });
        await save(1, { conditions: [ending(slowed, rounds(2))] });
        await press('Count down Slowed');
        await press('Count down Slowed');
        await save(2, { conditions: [ending(slowed, rounds(1))] });

        expect(requests.map(({ body }) => body)).toEqual([
            { lock_version: 0, kind: 'set_condition_end', effect_id, ends: rounds(1) },
            { lock_version: 1, kind: 'set_condition_end', effect_id, ends: rounds(2) },
            { lock_version: 2, kind: 'set_condition_end', effect_id, ends: rounds(1) },
            { lock_version: 3, kind: 'remove_condition', effect_id },
        ]);

        expect(rows()).toEqual([]);

        await save(3, { conditions: [slowed] });
        await press('Remove Slowed');

        expect(requests[4].body).toEqual({ lock_version: 4, kind: 'remove_condition', effect_id });
    });
});

describe('concentration', () => {
    it('ends the spell the player sees, once', async () => {
        await openStatus();
        await press('End concentration');

        expect(screen.queryByRole('button', { name: 'End concentration' })).toBeNull();

        expect(requests.map(({ body }) => body)).toEqual([
            { lock_version: 0, kind: 'end_concentration', effect_id: 'brenna-effect-hex' },
        ]);

        await save(0, { concentration: null });

        expect(screen.queryByText('Concentrating: Hex')).toBeNull();
    });
});

describe('focus on the web', () => {
    const inRows = { conditions: [ending(POISONED, rounds(1)), activeCondition('91', 'Slowed')] };

    it.each([
        ['Remove Poisoned', inRows, 'condition-poisoned'],
        ['Count down Poisoned', inRows, 'condition-poisoned'],
        [
            'Count down Poisoned',
            { conditions: [ending(POISONED, rounds(1))] },
            'condition-poisoned',
        ],
        ['Remove Slowed', inRows, 'Raise exhaustion'],
        // Their buttons in the grid can't be pressed until the spider's ends.
        ['Poisoned', { conditions: [TWICE_POISONED] }, 'Raise exhaustion'],
        ['Remove Poisoned', { conditions: [TWICE_POISONED] }, 'Raise exhaustion'],
        ['End concentration', {}, 'Raise exhaustion'],
        ['End concentration', { exhaustion_level: 6 }, 'Lower exhaustion'],
    ])('goes from %s to a control that stays (%#)', async (name, changes, target) => {
        const page = mockWebPage();
        await openStatus(changes);
        if (name.startsWith('Remove')) {
            await press(new RegExp(`^${name.slice('Remove '.length)} `));
        }
        // This one stays after it's pressed, so focus only moves if it's there.
        if (name === 'Poisoned') await focus(button(name));
        await press(name);
        await act(() => jest.advanceTimersByTimeAsync(0));

        expect(page.focusedAttribute('aria-label') ?? page.focusedAttribute('data-testid')).toBe(
            target,
        );

        // It can be out of view in a short window.
        expect(page.focus).toHaveBeenLastCalledWith({ preventScroll: false });

        page.restore();
    });

    const threeRounds = ending(POISONED, rounds(3));
    const PRONE = activeCondition('prone', 'Prone');
    const held = { conditions: [SPIDER_POISONED] };

    it.each<[string, Partial<CharacterSheet>, string | RegExp, Partial<CharacterSheet>, string]>([
        ['the condition', { conditions: [threeRounds] }, 'Count down Poisoned', {}, 'Poisoned'],
        [
            'its row',
            { conditions: [threeRounds, PRONE] },
            'Count down Poisoned',
            { conditions: [PRONE] },
            'Poisoned',
        ],
        ['its end choices', { conditions: [POISONED] }, 'By hand', {}, 'Poisoned'],
        [
            'the open part of its row',
            { conditions: [POISONED, PRONE] },
            'Remove Poisoned',
            { conditions: [PRONE] },
            'Poisoned',
        ],
        [
            'only its rounds',
            { conditions: [threeRounds] },
            'Count down Poisoned',
            { conditions: [POISONED] },
            'Poisoned',
        ],
        [
            'only its stepper',
            { conditions: [threeRounds] },
            'One round more',
            { conditions: [POISONED] },
            'Poisoned',
        ],
        [
            'a custom condition',
            { conditions: [activeCondition('91', 'Slowed')] },
            /^Slowed /,
            {},
            'Raise exhaustion',
        ],
        // Only the spider's is left, so its button can't be pressed.
        [
            "the player's own",
            { conditions: [TWICE_POISONED] },
            'Poisoned',
            held,
            'Raise exhaustion',
        ],
        [
            "the player's row",
            { conditions: [TWICE_POISONED] },
            /^Poisoned Until/,
            held,
            'Raise exhaustion',
        ],
        ['a spell', {}, 'End concentration', { concentration: null }, 'Raise exhaustion'],
        ['the last level', {}, 'Raise exhaustion', { exhaustion_level: 6 }, 'Lower exhaustion'],
    ])('follows when a refresh takes %s', async (_what, before, focused, now, target) => {
        const page = mockWebPage();
        const { client } = await openStatus({ conditions: [], ...before });
        if (focused === 'Remove Poisoned') await press(/^Poisoned Until/);
        await focus(
            focused === 'By hand' ? screen.getByRole('radio', { name: focused }) : button(focused),
        );
        await act(async () => {
            client.setQueryData(
                characterSheetQueryKey('brenna'),
                sheetWith({ conditions: [], ...now }, 1),
            );
            await jest.advanceTimersByTimeAsync(0);
        });

        const grid = page.focusedAttribute('data-testid')?.replace('condition-', '');

        expect(page.focusedAttribute('aria-label') ?? grid).toBe(
            target === 'Poisoned' ? 'poisoned' : target,
        );

        page.restore();
    });

    // Jest can't tell whether the pad tried to take it back. That was checked in a real browser.
    it('leaves focus to the container when a resize replaces that', async () => {
        const page = mockWebPage();
        await openStatus({ conditions: [threeRounds] }, 390);
        await focus(button('Count down Poisoned'));
        await setWindow({ width: 820 });

        expect(page.focusedAttribute('aria-label')).toBe('Close');

        page.restore();
    });

    it('goes to Condition on closing when the mark that opened Status has gone', async () => {
        const page = mockWebPage();
        await openStatus();
        await press('Close');
        await press(/^Inspired, open status/);
        await fireEvent.press(inspiration());
        page.blur();
        await save(0, { inspiration: false });

        // Opening it again would have moved focus to Close.
        expect(page.focusedAttribute('aria-label')).toBeNull();

        const condition = screen.getByRole('button', { name: /^Condition\. Open status/ });

        expect(condition.props.accessibilityState.expanded).toBe(true);

        await press('Close');

        expect(page.focusedAttribute('data-plate-control')).toBe('condition');

        page.restore();
    });
});
