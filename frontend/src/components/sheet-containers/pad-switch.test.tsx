import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Platform } from 'react-native';

import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { PadSwitch } from './pad-switch';

beforeEach(() => setWindow({ width: 390, fontScale: 1 }));

afterEach(() => jest.restoreAllMocks());

const LENGTHS = [
    { key: 'short', label: 'Short rest' },
    { key: 'long', label: 'Long rest' },
    { key: 'none', label: 'No rest' },
] as const;

type RestSwitchProps = { role: 'tablist' | 'radiogroup'; outlined?: boolean; disabled?: boolean };

function RestSwitch({ role, outlined, disabled }: RestSwitchProps) {
    const [value, setValue] = useState<(typeof LENGTHS)[number]['key']>('short');
    return (
        <PadSwitch
            role={role}
            label="Rest length"
            options={LENGTHS}
            value={value}
            onChange={setValue}
            optionWidth={70}
            onPlate={role === 'tablist'}
            outlined={outlined}
            disabled={disabled}
        />
    );
}

describe('PadSwitch', () => {
    it.each([
        ['tablist', 'tab', 'selected', colors.card],
        ['radiogroup', 'radio', 'checked', colors.structural],
    ] as const)('is a %s that marks the chosen %s', async (role, option, state, fill) => {
        await render(<RestSwitch role={role} />);

        expect(screen.getByLabelText('Rest length')).toHaveProp('role', role);

        await fireEvent.press(screen.getByRole(option, { name: 'Long rest' }));

        expect(screen.getAllByRole(option, { [state]: true })).toEqual([
            screen.getByRole(option, { name: 'Long rest' }),
        ]);

        expect(screen.getByRole(option, { name: 'Long rest' })).toHaveStyle({
            backgroundColor: fill,
        });
    });

    it.each([
        ['phone', 390, 44],
        ['tablet', 820, 56],
    ])('can outline its choices, on a %s', async (_breakpoint, width, minHeight) => {
        await setWindow({ width, fontScale: 1 });
        await render(<RestSwitch role="radiogroup" outlined />);

        expect(screen.getByRole('radio', { name: 'Long rest' })).toHaveStyle({
            minHeight,
            backgroundColor: colors.card,
            boxShadow: `inset 0 0 0 1.5px ${colors.structural}`,
        });

        expect(screen.getByRole('radio', { name: 'Short rest' })).toHaveStyle({
            backgroundColor: colors.structural,
        });
    });

    it.each([
        ['tablist', 'tab', 'ArrowRight', 'ArrowLeft'],
        ['radiogroup', 'radio', 'ArrowDown', 'ArrowUp'],
    ] as const)('moves a %s with the keyboard', async (role, option, next, previous) => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<RestSwitch role={role} />);
        const chosen = () => screen.getAllByRole(option).find(({ props }) => props.tabIndex === 0);
        const steps = [
            [next, 'Long rest'],
            [previous, 'Short rest'],
            [previous, 'No rest'],
            [next, 'Short rest'],
            ['End', 'No rest'],
            ['Home', 'Short rest'],
        ];

        for (const [key, name] of steps) {
            await fireEvent(chosen()!, 'keyDown', { key, preventDefault: jest.fn() });

            expect(chosen()).toHaveAccessibleName(name);
        }
    });

    it("keeps focus where it is, and its choice, while it's disabled", async () => {
        const page = mockWebPage();
        await render(<RestSwitch role="radiogroup" outlined disabled />);
        const [short, long] = screen.getAllByRole('radio');
        await fireEvent.press(long);
        await fireEvent(short, 'keyDown', { key: 'ArrowDown', preventDefault: jest.fn() });

        expect(page.focus).not.toHaveBeenCalled();

        expect(short).toBeChecked();

        for (const radio of [short, long]) {
            expect(radio).toBeDisabled();

            // Natively disabled, it would turn touches away, and in a browser lose its focus.
            expect(radio.props.onStartShouldSetResponder()).toBe(true);

            expect(radio).toHaveProp('accessibilityDisabled', true);
        }

        expect(long).toHaveStyle({ boxShadow: `inset 0 0 0 1.5px ${colors.rule}` });

        page.restore();
    });

    it('stays reachable for every option on Android, where tabIndex would block TalkBack', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        await render(<RestSwitch role="tablist" />);

        for (const tab of screen.getAllByRole('tab')) expect(tab.props.tabIndex).toBeUndefined();
    });

    it('wraps instead of splitting a word when text is enlarged', async () => {
        await setWindow({ fontScale: 2 });
        await render(<RestSwitch role="tablist" />);

        expect(screen.getByLabelText('Rest length')).toHaveStyle({ flexWrap: 'wrap' });

        expect(screen.getByRole('tab', { name: 'No rest' })).toHaveStyle({ flexBasis: 140 });
    });
});
