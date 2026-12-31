import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, DeviceEventEmitter, Platform, ScrollView } from 'react-native';

import type { CharacterSheet, Money } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { texts } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from '..';

/** Every request the app has sent, for the test to answer. */
let requests: HeldRequest[];

beforeEach(() => {
    requests = holdRequests();
});

afterEach(() => {
    stopHoldingRequests();
    jest.restoreAllMocks();
});

/** Brenna's sheet with other coins, as Rails would send it at a version. */
function sheetWith(money: Partial<Money>, lock_version: number): CharacterSheet {
    const brenna = loadSheetFixture('brenna');
    return { ...brenna, lock_version, money: { ...brenna.money, ...money } };
}

/** Shows Brenna's Gear, already loaded, in a window this wide. */
async function openGear(width: number) {
    await setWindow({ width, height: 900, fontScale: 1 });
    const client = createTestQueryClient();
    const queryKey = characterSheetQueryKey('brenna');
    client.setQueryDefaults(queryKey, { staleTime: Infinity, gcTime: Infinity });
    client.setQueryData(queryKey, loadSheetFixture('brenna'));
    return renderWithQuery(<CharacterSheetScreen id="brenna" initialTab="gear" />, client);
}

/** Opens the pad from a coin's tile on Gear. */
async function openPad(width = 390, tile = '112 Gold') {
    const view = await openGear(width);
    await press(tile);
    return view;
}

const pad = () =>
    screen
        .queryAllByLabelText(/^(Copper|Silver|Electrum|Gold|Platinum)$/)
        .find(({ props }) => props.role === 'dialog');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.press(button(name));
const chooseCoin = async (name: string) => fireEvent.press(screen.getByRole('tab', { name }));
const choose = async (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const field = (coin: string) => screen.getByLabelText(`${coin} amount`);
/** What each failure on screen says. */
const alerts = () =>
    screen
        .queryAllByTestId('warning-strip')
        .filter(({ parent }) => parent?.props.role === 'alert')
        .map((strip) => texts(strip).join(''));
/** A sentence on screen, which can have bold parts. */
const note = (text: string) => screen.getByText(text);

/** Brings the amount to 15 and spends it. */
async function spend15() {
    await press('10 more');
    await press('5 more');
    await press('Spend 15 gold');
}

const answer = (index: number, status: number, body: object) =>
    act(() => requests[index].respond(status, body));
const refuse = (index: number, status: number, code: string, message?: string) =>
    answer(index, status, { error: { code, message } });

describe('opening the money pad', () => {
    it.each([
        [390, 'pushed-screen', 5],
        [820, 'surface-body', 0],
        [1440, 'surface-body', 0],
    ])('shows the coin that was pressed, at %i', async (width, container, tiles) => {
        await openPad(width, '30 Silver');
        const surface = within(pad()!);

        expect(screen.getByTestId(container)).toBeOnTheScreen();

        expect(surface.getByRole('heading', { name: 'Silver' })).toBeOnTheScreen();

        expect(surface.getByText('Brenna Duskhollow')).toBeOnTheScreen();

        expect(surface.getByRole('tab', { selected: true })).toHaveAccessibleName('Silver');

        expect(surface.getByRole('radio', { checked: true })).toHaveAccessibleName('Spend');

        expect(surface.getByText('Brenna has 30 silver.')).toBeOnTheScreen();

        expect(surface.getByRole('button', { name: 'Enter an amount' })).toBeDisabled();

        // Gear's own tiles are behind the panel, but a phone's push covers them all.
        expect(surface.queryAllByRole('button', { name: /^\d+ [A-Z]/ })).toHaveLength(tiles);
    });

    it("switches coin in place, from the switch or a phone's tiles, and keeps each amount", async () => {
        await openPad();
        await press('5 more');
        await chooseCoin('Electrum');

        expect(note('Brenna has 0 electrum.')).toBeOnTheScreen();

        await choose('Gain');
        await press('One more');

        expect(button('Gain 1 electrum')).toBeEnabled();

        await fireEvent.press(within(pad()!).getByRole('button', { name: '112 Gold' }));

        expect(button('Gain 5 gold')).toBeEnabled();

        expect(requests).toEqual([]);
    });

    it('keeps the coin, the choice and every amount across 720 and back', async () => {
        await openPad();
        await press('5 more');
        await chooseCoin('Platinum');
        await choose('Gain');
        await press('10 more');
        await setWindow({ width: 820 });

        expect(field('Platinum')).toHaveProp('value', '10');

        expect(button('Gain 10 platinum')).toBeEnabled();

        await setWindow({ width: 390 });

        expect(button('Gain 10 platinum')).toBeEnabled();

        await chooseCoin('Gold');

        expect(button('Gain 5 gold')).toBeEnabled();
    });

    it('closes without sending anything, and leaves the tile it came from as it was', async () => {
        await openPad(820);

        const tile = () =>
            screen.getByRole('button', { name: '112 Gold', includeHiddenElements: true });

        expect(tile()).toBeExpanded();

        await press('10 more');
        await chooseCoin('Copper');

        expect(tile()).toBeExpanded();

        await press('Close');

        expect(pad()).toBeUndefined();

        expect(tile()).toBeCollapsed();

        expect(requests).toEqual([]);
    });
});

it("doesn't leave room for the keyboard twice", async () => {
    await openPad(820);
    const bottomInset = () => screen.getByTestId('panel-bottom-inset').props.edges.bottom;

    expect(bottomInset()).not.toBe('off');

    await act(async () => {
        DeviceEventEmitter.emit('keyboardWillShow', {
            duration: 0,
            endCoordinates: { screenX: 0, screenY: 500, width: 820, height: 400 },
        });
    });

    expect(bottomInset()).toBe('off');
});

describe('before anything is sent', () => {
    it('says what the balance becomes', async () => {
        await openPad();
        await press('10 more');
        await press('5 more');

        expect(note('112 gold becomes 97. The other coins stay as they are.')).toBeOnTheScreen();

        await choose('Gain');

        expect(note('112 gold becomes 127. The other coins stay as they are.')).toBeOnTheScreen();
    });

    it('has buttons for 1, 5, 10 and 50, which add up', async () => {
        await openPad();
        const names = screen.getAllByRole('button', { name: /^\d+ more$/ });

        expect(names.map(({ props }) => props.accessibilityLabel)).toEqual([
            '1 more',
            '5 more',
            '10 more',
            '50 more',
        ]);

        await press('50 more');
        await press('10 more');

        expect(button('Spend 60 gold')).toBeEnabled();
    });

    it('stops an overspend but not a gain, and spends exactly everything', async () => {
        await openPad(820);
        await fireEvent.changeText(field('Gold'), '113');
        await fireEvent(field('Gold'), 'submitEditing');

        expect(note('Only 112 gold to spend.')).toBeOnTheScreen();

        expect(button('Spend 113 gold')).toBeDisabled();

        await choose('Gain');

        expect(button('Gain 113 gold')).toBeEnabled();

        await choose('Spend');
        await press('One less');

        expect(button('Spend 112 gold')).toBeEnabled();

        expect(requests).toEqual([]);
    });

    it.each([
        ['', 'Brenna has 112 gold.'],
        ['0', 'Enter a whole number from 1 to 999,999.'],
        ['2.5', 'Enter a whole number from 1 to 999,999.'],
    ])('does not send "%s", and says "%s"', async (text, message) => {
        await openPad(820);
        await fireEvent.changeText(field('Gold'), text);
        await fireEvent(field('Gold'), 'submitEditing');

        expect(button('Enter an amount')).toBeDisabled();

        expect(note(message)).toBeOnTheScreen();

        expect(field('Gold')).toHaveProp('value', text);

        expect(requests).toEqual([]);
    });

    it('goes back to the balance when stepped down to nothing', async () => {
        await openPad();
        await press('One more');
        await press('One less');
        await press('One less');

        expect(note('Brenna has 112 gold.')).toBeOnTheScreen();
    });
});

describe('saving', () => {
    it('spends once, then shows the new balance everywhere with the amount cleared', async () => {
        await openPad();
        await spend15();
        await fireEvent.press(button('Saving'));

        expect(button('Saving')).toBeDisabled();

        expect(requests.map(({ method, path, body }) => [method, path, body])).toEqual([
            ['POST', 'brenna/money', { lock_version: 0, kind: 'spend', coin: 'gold', amount: 15 }],
        ]);

        await answer(0, 200, sheetWith({ gold: 97 }, 1));

        expect(note('Brenna has 97 gold.')).toBeOnTheScreen();

        expect(within(pad()!).getByRole('button', { name: '97 Gold' })).toBeOnTheScreen();

        expect(button('Enter an amount')).toBeDisabled();

        await press('Back');

        expect(button('97 Gold')).toBeOnTheScreen();

        expect(requests).toHaveLength(1);
    });

    it('sends a typed amount with Enter', async () => {
        await openPad(1440, '0 Electrum');
        await choose('Gain');
        await fireEvent.changeText(field('Electrum'), '4');
        await fireEvent(field('Electrum'), 'submitEditing');

        expect(requests[0].body).toEqual({
            lock_version: 0,
            kind: 'gain',
            coin: 'electrum',
            amount: 4,
        });
    });

    it('keeps an amount changed while the last one was saving', async () => {
        await openPad(820);
        await spend15();
        await fireEvent.changeText(field('Gold'), '3');
        await answer(0, 200, sheetWith({ gold: 97 }, 1));

        expect(button('Spend 3 gold')).toBeEnabled();
    });
});

describe('when a change is not saved', () => {
    it("shows Rails' own sentence and keeps the amount", async () => {
        await openPad();
        await spend15();
        await refuse(0, 422, 'invalid_input', 'Only 14 gold to spend.');

        expect(alerts()).toEqual(["15 gold wasn't spent. Only 14 gold to spend."]);

        expect(button('Spend 15 gold')).toBeEnabled();
    });

    it('shows the new balance when the sheet had changed, and stops what is now an overspend', async () => {
        await openPad();
        await spend15();
        await refuse(0, 409, 'stale_version');
        await answer(1, 200, sheetWith({ gold: 14 }, 5));

        expect(alerts()).toEqual([
            '15 gold may not have been spent. The sheet had changed. There is 14 gold now, so check before trying again.',
        ]);

        expect(note('Only 14 gold to spend.')).toBeOnTheScreen();

        expect(button('Spend 15 gold')).toBeDisabled();
    });

    it('never repeats a spend whose reply was lost until the player presses again', async () => {
        await openPad();
        await spend15();
        await act(() => requests[0].drop());
        await answer(1, 200, sheetWith({ gold: 97 }, 1));

        expect(alerts()).toEqual([
            '15 gold may already be spent. The connection dropped. There is 97 gold now, so check before trying again.',
        ]);

        expect(note('97 gold becomes 82. The other coins stay as they are.')).toBeOnTheScreen();

        await act(() => jest.advanceTimersByTimeAsync(60_000));

        expect(requests.map(({ method }) => method)).toEqual(['POST', 'GET']);

        await press('Spend 15 gold');

        expect(alerts()).toEqual([]);

        expect(requests[2].body).toMatchObject({ lock_version: 1, amount: 15 });
    });

    it('says the balance may be old when it could not be fetched, and fetches before trying again', async () => {
        await openPad();
        await spend15();
        await act(() => requests[0].drop());
        await act(() => requests[1].drop());

        expect(alerts()).toEqual([
            '15 gold may already be spent. The connection dropped, so the balance here may be out of date.',
        ]);

        await press('Spend 15 gold');

        expect(requests[2].method).toBe('GET');

        await answer(2, 200, sheetWith({ gold: 97 }, 1));

        // It had been saved, so the second one isn't sent.
        expect(requests).toHaveLength(3);

        expect(alerts()).toEqual([
            '15 gold may not have been spent. The sheet had changed. There is 97 gold now, so check before trying again.',
        ]);
    });

    it("keeps one coin's failure while another is saved, and forgets it when the pad closes", async () => {
        await openPad();
        await spend15();
        await chooseCoin('Electrum');
        await refuse(0, 500, 'error');

        await answer(1, 200, sheetWith({}, 0));
        await choose('Gain');
        await press('One more');
        await press('Gain 1 electrum');
        await answer(2, 200, sheetWith({ electrum: 1 }, 1));

        expect(alerts()).toEqual([expect.stringContaining('15 gold may already be spent.')]);

        await press('Back');

        expect(alerts()).toEqual([]);
    });

    it.each([390, 820])(
        'shows a failure on Gear when the pad closed first, at %i',
        async (width) => {
            const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
            await openPad(width);
            await spend15();
            await press(width === 390 ? 'Back' : 'Close');
            await refuse(0, 422, 'invalid_input', 'Only 14 gold to spend.');

            const message = "15 gold wasn't spent. Only 14 gold to spend.";

            const money = screen
                .getAllByTestId('block')
                .find((block) => within(block).queryByRole('heading', { name: 'Money' }));

            expect(within(money!).getByTestId('warning-strip')).toBeOnTheScreen();

            expect(alerts()).toEqual([message]);

            expect(announce).toHaveBeenCalledWith(message);

            // The pad shows it too, and then it's been seen.
            await press('112 Gold');

            expect(alerts()).toEqual([message]);

            await press(width === 390 ? 'Back' : 'Close');

            expect(alerts()).toEqual([]);
        },
    );

    it('tells a player who is not signed in', async () => {
        await openPad();
        await spend15();
        await refuse(0, 401, 'unauthorized', 'For developers.');

        expect(alerts()).toEqual(["15 gold wasn't spent. You're not signed in."]);
    });
});

describe('giving focus back', () => {
    it('goes to the coin that opened the pad, even after switching coins', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await openPad(820);
        await chooseCoin('Copper');
        const focus = jest
            .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
            .mockImplementation(() => {});
        await press('Close');
        await act(() => jest.advanceTimersByTimeAsync(50));

        expect(focus).toHaveBeenLastCalledWith(
            expect.objectContaining({
                props: expect.objectContaining({ testID: 'coin-gold' }),
            }),
            'focus',
        );
    });

    // React Native would scroll all of Gear into view, not the coin, which moves the coin away.
    it.each([
        [390, 'Back'],
        [820, 'Close'],
    ])('holds the page still meanwhile on Android, at %i', async (width, close) => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await openPad(width);
        // A side panel takes focus as it opens.
        await act(() => jest.advanceTimersByTimeAsync(50));
        // Jest's views all share this one.
        const { setNativeProps } = ScrollView.prototype as unknown as { setNativeProps: jest.Mock };
        setNativeProps.mockClear();
        await press(close);
        await act(() => jest.advanceTimersByTimeAsync(50));

        const changes = setNativeProps.mock.calls.map(([change], index) => [
            setNativeProps.mock.contexts[index].props.testID,
            change,
        ]);

        expect(changes).toEqual([
            ['sheet-scroll', { scrollsChildToFocus: false }],
            ['coin-gold', { hasTVPreferredFocus: true }],
            ['coin-gold', { hasTVPreferredFocus: false }],
            ['sheet-scroll', { scrollsChildToFocus: true }],
        ]);
    });
});
