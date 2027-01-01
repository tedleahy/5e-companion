import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactElement } from 'react';
import { Platform, Text, type ViewProps } from 'react-native';

import { setWindow } from '@/test-utils/window';

import { AmountPad, readAmount } from './amount-pad';
import * as focus from './sheet-containers/focus';

beforeEach(() => setWindow({ width: 1280, height: 900, fontScale: 1 }));

const onApply = jest.fn();

beforeEach(() => onApply.mockClear());

/** The pad as damage would use it, to keep money's words out of it. */
function DamagePad({ start = '', applies = true }: { start?: string; applies?: boolean }) {
    const [text, setText] = useState(start);
    return (
        <AmountPad
            label="Damage amount"
            text={text}
            onChangeText={setText}
            quickAmounts={[1, 2, 5]}
            note={<Text>31 becomes less.</Text>}
            problem={readAmount(text) === null ? 'Damage is a whole number.' : null}
            action={`Apply ${readAmount(text)} damage`}
            onApply={applies ? () => onApply(readAmount(text)) : null}
        />
    );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = async (name: string) => fireEvent.press(button(name));
const field = () => screen.getByLabelText('Damage amount');

describe('readAmount', () => {
    it.each([
        ['', 0],
        [' 15 ', 15],
        ['007', 7],
        ['999999', 999_999],
        ['1000000', null],
        ['2.5', null],
        ['2,5', null],
        ['-3', null],
        ['1e3', null],
        ['ten', null],
    ])('reads "%s" as %s', (text, amount) => {
        expect(readAmount(text)).toBe(amount);
    });
});

describe('AmountPad', () => {
    it('adds the amounts it was given, and steps by one from 0 to the limit', async () => {
        await setWindow({ width: 390 });
        await render(<DamagePad />);

        expect(screen.getByText('0')).toBeOnTheScreen();

        await press('One less');

        expect(screen.getByText('0')).toBeOnTheScreen();

        for (const name of ['5 more', '2 more', 'One more', 'One more', 'One less']) {
            await press(name);
        }

        expect(button('Apply 8 damage')).toBeEnabled();

        await screen.unmount();
        await render(<DamagePad start="999998" />);
        await press('5 more');

        expect(button('Apply 999999 damage')).toBeEnabled();
    });

    it('has no field on a phone, so that nothing opens a keyboard', async () => {
        await setWindow({ width: 719 });
        await render(<DamagePad start="7" />);

        expect(screen.queryByLabelText('Damage amount')).toBeNull();

        expect(screen.getByText('7')).toBeOnTheScreen();
    });

    it('takes a typed amount, which Enter and the button apply', async () => {
        await render(<DamagePad />);
        await fireEvent.changeText(field(), '12');
        await fireEvent(field(), 'submitEditing');

        expect(onApply).toHaveBeenLastCalledWith(12);

        await press('Apply 12 damage');

        expect(onApply).toHaveBeenCalledTimes(2);
    });

    it('keeps what it cannot apply, says why, and applies it neither way', async () => {
        await render(<DamagePad />);
        await fireEvent.changeText(field(), '2.5');
        await fireEvent(field(), 'submitEditing');

        expect(screen.getByText('Damage is a whole number.')).toBeOnTheScreen();

        expect(screen.queryByText('31 becomes less.')).toBeNull();

        expect(field()).toHaveProp('value', '2.5');

        expect(button(/^Apply/)).toBeDisabled();

        await screen.unmount();
        await render(<DamagePad start="3" applies={false} />);
        await fireEvent(field(), 'submitEditing');

        expect(button('Apply 3 damage')).toBeDisabled();

        expect(onApply).not.toHaveBeenCalled();
    });

    it.each([
        [1279, false],
        [1280, true],
    ])('explains Enter and Esc on desktop only, at %i', async (width, shown) => {
        await setWindow({ width });
        await render(<DamagePad />);

        expect(screen.queryByText(/closes the panel/) !== null).toBe(shown);
    });

    it('moves focus off the button as it is pressed from the keyboard', async () => {
        const focusView = jest.spyOn(focus, 'focusView').mockImplementation(() => {});
        await render(<DamagePad start="7" />);

        // A tap on a phone doesn't focus the button, and neither does Enter in the field.
        await press('Apply 7 damage');
        await fireEvent(field(), 'submitEditing');

        expect(focusView).not.toHaveBeenCalled();

        await fireEvent(button('Apply 7 damage'), 'focus');
        await press('Apply 7 damage');

        const [view] = focusView.mock.calls[0] as unknown as [ReactElement<ViewProps>];

        expect(view.props['aria-label'] ?? view.props.accessibilityLabel).toBe('1 more');

        await fireEvent(button('Apply 7 damage'), 'blur');
        await press('Apply 7 damage');

        expect(focusView).toHaveBeenCalledTimes(1);

        expect(onApply).toHaveBeenCalledTimes(4);
    });

    it.each<[string, typeof Platform.OS, number, number, boolean]>([
        ['a phone on its side', 'android', 820, 360, false],
        ['an iPhone on its side', 'ios', 932, 430, false],
        ['a tablet on its side', 'android', 1180, 820, true],
        ['a short browser window', 'web', 1280, 430, true],
    ])('on %s, opens a keyboard only with room for it', async (_name, os, width, height, types) => {
        const platform = jest.replaceProperty(Platform, 'OS', os);
        await setWindow({ width, height });
        await render(<DamagePad start="2" />);

        expect(screen.queryAllByLabelText('Damage amount')).toHaveLength(types ? 1 : 0);

        // Without the field, the other controls still reach any amount.
        await press('5 more');
        await press('One more');
        await press('Apply 8 damage');

        expect(onApply).toHaveBeenCalledWith(8);

        platform.restore();
    });

    it('keeps enlarged numbers and signs inside their boxes', async () => {
        await setWindow({ width: 820, fontScale: 2 });
        await render(<DamagePad start="15" />);

        // Each box is 52 tall.
        expect(field()).toHaveProp('allowFontScaling', false);

        expect(field()).toHaveStyle({ fontSize: 45 });

        expect(screen.getByText('+')).toHaveProp('allowFontScaling', false);
    });
});
