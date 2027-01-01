import { act, fireEvent, screen, within } from '@testing-library/react-native';

import type { ActiveCondition } from '@/api/character-sheet';
import { activeCondition } from '@/test-utils/active-condition';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import {
    addCondition,
    ending,
    focusedProps,
    nameField,
    openCustom,
    openStatus,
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

    expect(addCondition().getByRole('radio', { checked: true })).toHaveAccessibleName('By hand');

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

it('changes nothing when the player goes back', async () => {
    const page = mockWebPage();
    await openStatus({}, 390);
    await openCustom('Slowed');
    await pressAdd('Back');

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

it('shows the one being saved when Custom is opened again', async () => {
    await openStatus();
    await openCustom('Slowed');
    await pressAdd('Add Slowed');
    await pressAdd('Close');
    await openCustom();

    expect(nameField().props.value).toBe('Slowed');

    expect(addCondition().getByRole('button', { name: 'Saving' })).toBeOnTheScreen();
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

// On a small phone with enlarged text, the keyboard and a warning together left the form no height.
it('keeps a warning back while the keyboard needs its room', async () => {
    await openStatus({});
    await openCustom('Slowed');
    await pressAdd('Add Slowed');
    const error = { code: 'invalid_input', message: 'Give the condition a name.' };
    await act(() => requests[0].respond(422, { error }));
    const warning = () => addCondition().queryByText(/Give the condition a name\./);

    expect(warning()).toBeOnTheScreen();

    await fireEvent(nameField(), 'focus');

    expect(warning()).toBeNull();

    await fireEvent(nameField(), 'blur');

    expect(warning()).toBeOnTheScreen();
});

it('comes last in the grid', async () => {
    await openStatus();
    const grid = within(status().getByLabelText('Conditions')).getAllByRole('button');

    expect(grid.at(-1)).toHaveAccessibleName('Custom condition');
});
