import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import type { ActiveCondition } from '@/api/character-sheet';
import { activeCondition } from '@/test-utils/active-condition';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { texts } from '@/test-utils/sheet-queries';
import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import {
    addCondition,
    ending,
    focusedProps,
    nameField,
    openCustom,
    openStatus,
    reopen,
    rounds,
    sheetWith,
    status,
} from './test-helpers';

/** Every request the app has sent, for the test to answer. */
let requests: HeldRequest[];

beforeEach(() => {
    requests = holdRequests();
});

afterEach(() => {
    stopHoldingRequests();
});

const SLOWED = activeCondition('91', 'Slowed');
const pressAdd = async (name: string) =>
    fireEvent.press(addCondition().getByRole('button', { name }));
const choose = async (name: string) => fireEvent.press(addCondition().getByRole('radio', { name }));
const isOpen = () => screen.queryByLabelText('Add condition') !== null;
const save = (...conditions: ActiveCondition[]) =>
    act(() => requests[0].respond(200, sheetWith({ conditions }, 1)));

it.each([390, 820])('sends the name and end together, then opens its row, at %i', async (width) => {
    await openStatus({}, width);
    await openCustom('  Slowed   by mud ');
    await choose('Rounds');
    await pressAdd('One round more');

    expect(requests).toEqual([]);

    await pressAdd('Add Slowed by mud');
    await pressAdd('Saving');

    expect(requests.map(({ body }) => body)).toEqual([
        { lock_version: 0, kind: 'add_custom_condition', name: 'Slowed by mud', ends: rounds(2) },
    ]);

    await save(
        activeCondition('poisoned', 'Poisoned'),
        ending(activeCondition('91', 'Slowed by mud'), rounds(2)),
    );

    expect(isOpen()).toBe(false);

    expect(status().getByLabelText('When Slowed by mud ends')).toBeOnTheScreen();

    expect(status().getByRole('button', { name: 'Remove Slowed by mud' })).toBeOnTheScreen();
});

it('ends by hand unless the player chooses, and needs a name', async () => {
    await openStatus();
    await openCustom('   ');
    const ends = addCondition().getAllByRole('radio');

    expect(ends.flatMap((radio) => texts(radio))).toEqual([
        'By hand',
        'Rounds',
        'Any rest',
        'Long rest',
    ]);

    expect(addCondition().getByRole('radio', { checked: true })).toHaveAccessibleName('By hand');

    expect(addCondition().getByText('Brenna Duskhollow')).toBeOnTheScreen();

    expect(
        addCondition().getByText(
            'The app shows the name on the plate. It applies no rules for it.',
        ),
    ).toBeOnTheScreen();

    expect(addCondition().getByRole('button', { name: 'Enter a name' })).toBeDisabled();

    await fireEvent.changeText(nameField(), 'Slowed');

    expect(addCondition().getByRole('button', { name: 'Add Slowed' })).toBeEnabled();
});

it('says how to count down only with rounds', async () => {
    await openStatus();
    await openCustom();

    expect(addCondition().queryByText(/^Count a round down/)).toBeNull();

    await choose('Rounds');

    expect(
        addCondition().getByText(
            "Count a round down in Status at the end of Brenna's turn. The last one removes the condition.",
        ),
    ).toBeOnTheScreen();

    expect(addCondition().getByText('1')).toBeOnTheScreen();

    expect(addCondition().getByRole('button', { name: 'One round less' })).toBeDisabled();
});

it('keeps what was entered when the window crosses 720', async () => {
    await openStatus({}, 390);
    await openCustom('Slowed');
    await choose('Long rest');
    await setWindow({ width: 820 });

    expect(nameField().props.value).toBe('Slowed');

    expect(addCondition().getByRole('radio', { checked: true })).toHaveAccessibleName('Long rest');
});

it("leaves a standard condition's button off for one of the same name", async () => {
    await openStatus();
    await openCustom('Stunned');
    await pressAdd('Add Stunned');
    await save(activeCondition('91', 'Stunned'));

    const stunned = status().getByTestId('condition-stunned');

    expect(stunned.props.accessibilityState.selected).toBe(false);

    expect(status().getByText(/^Concentrating on Hex/)).toBeOnTheScreen();
});

it.each([
    ['Back', 390, () => pressAdd('Back')],
    ['Close', 820, () => pressAdd('Close')],
    [
        'Escape',
        820,
        () => fireEvent(screen.getByLabelText('Add condition'), 'keyDown', { key: 'Escape' }),
    ],
] as const)('changes nothing when the player leaves by %s', async (_way, width, leave) => {
    const page = mockWebPage();
    await openStatus({}, width);
    await openCustom('Slowed');
    await leave();

    expect(isOpen()).toBe(false);

    expect(requests).toEqual([]);

    expect(page.focusedAttribute('aria-label')).toBe('Custom condition');

    await openCustom();

    expect(nameField().props.value).toBe('');

    page.restore();
});

it('gives focus to the new row, unless the player has gone back to Status', async () => {
    const page = mockWebPage();
    await openStatus();
    await openCustom('Slowed');
    await pressAdd('Add Slowed');
    await save(SLOWED);

    expect(focusedProps(page).accessibilityState.expanded).toBe(true);

    await openCustom('Dazed');
    await pressAdd('Add Dazed');
    await pressAdd('Close');
    await act(() =>
        requests[1].respond(
            200,
            sheetWith({ conditions: [SLOWED, activeCondition('92', 'Dazed')] }, 2),
        ),
    );

    expect(status().getByLabelText('When Dazed ends')).toBeOnTheScreen();

    expect(page.focusedAttribute('aria-label')).toBe('Custom condition');

    page.restore();
});

it.each(['Add condition', 'Status'])('shows the one being saved after %s closes', async (what) => {
    const page = mockWebPage();
    await openStatus();
    await openCustom('Slowed');
    await choose('Long rest');
    await pressAdd('Add Slowed');
    await pressAdd('Close');
    if (what === 'Status') {
        await fireEvent.press(status().getByRole('button', { name: 'Close' }));
        await reopen();
    }
    await openCustom();

    expect(nameField().props.value).toBe('Slowed');

    expect(addCondition().getByRole('radio', { checked: true })).toHaveAccessibleName('Long rest');

    expect(addCondition().getByRole('button', { name: 'Saving' })).toBeOnTheScreen();

    await save(ending(SLOWED, { kind: 'long_rest', rounds: null }));

    expect(isOpen()).toBe(false);

    expect(focusedProps(page).accessibilityState.expanded).toBe(true);

    page.restore();
});

// It would look chosen, and then the row would open with the end that was sent.
it("doesn't take another end while it saves", async () => {
    await openStatus();
    await openCustom('Slowed');
    await choose('Rounds');
    await pressAdd('Add Slowed');
    await choose('Long rest');

    expect(addCondition().getByRole('radio', { checked: true })).toHaveAccessibleName('Rounds');

    expect(addCondition().getByRole('radio', { name: 'Long rest' })).toBeDisabled();

    expect(addCondition().getByLabelText('One round less')).toBeDisabled();

    expect(addCondition().getByLabelText('One round more')).toBeDisabled();

    await act(() => requests[0].respond(422, { error: { code: 'invalid_input', message: 'No.' } }));
    await choose('Long rest');

    expect(addCondition().getByRole('radio', { checked: true })).toHaveAccessibleName('Long rest');
});

// Android replaces the field at 720, and the old one doesn't say that it lost focus.
it("doesn't draw focus on the name after the phone is turned", async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    await openStatus({}, 390);
    await openCustom('Slowed');
    const field = () => nameField().parent;

    expect(field()).toHaveStyle({ boxShadow: `inset 0 0 0 1.5px ${colors.rule}` });

    await fireEvent(nameField(), 'focus');

    expect(field()).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.structural}` });

    await setWindow({ width: 820 });

    expect(field()).toHaveStyle({ boxShadow: `inset 0 0 0 1.5px ${colors.rule}` });

    platform.restore();
});

// Rails puts these in one condition. JavaScript ends a lowercase word with another sigma.
it('opens its row under the same name in other capitals', async () => {
    const before = activeCondition('91', 'ΟΣ');
    await openStatus({ conditions: [before] });
    await openCustom('οσ');
    await pressAdd('Add οσ');
    await save({
        ...before,
        instances: 2,
        effects: [...before.effects, { ...before.effects[0], id: 'effect-92' }],
    });

    expect(isOpen()).toBe(false);

    expect(status().getByLabelText('When ΟΣ ends')).toBeOnTheScreen();
});

it('stays open on what the player has typed since', async () => {
    await openStatus();
    await openCustom('Slowed');
    await pressAdd('Add Slowed');
    await fireEvent.changeText(nameField(), 'Dazed');
    await pressAdd('Saving');
    await save(SLOWED);

    expect(requests).toHaveLength(1);

    expect(addCondition().getByRole('button', { name: 'Add Dazed' })).toBeEnabled();
});

it.each([
    ['foot', 390, 812, 1],
    ['foot', 820, 1180, 1.5],
    ['form', 820, 360, 2],
    ['form', 360, 640, 2],
] as const)(
    'has a warning and Add in the %s at %ix%i, at %ix text',
    async (place, width, height, fontScale) => {
        await openStatus({}, width);
        await setWindow({ width, height, fontScale });
        await openCustom('Slowed');
        await pressAdd('Add Slowed');
        const error = { code: 'invalid_input', message: 'Give the condition a name.' };
        await act(() => requests[0].respond(422, { error }));
        const part = within(
            addCondition().getByTestId(place === 'foot' ? 'surface-footer' : 'surface-body'),
        );

        expect(part.getByText(/Give the condition a name\./)).toBeOnTheScreen();

        expect(part.getByRole('button', { name: 'Add Slowed' })).toBeEnabled();
    },
);

it('comes last in the grid', async () => {
    await openStatus();
    const grid = within(status().getByLabelText('Conditions')).getAllByRole('button');

    expect(grid.at(-1)).toHaveAccessibleName('Custom condition');
});
