import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';

import { colors } from '@/theme';

import { InsetPressable } from './inset-pressable';

afterEach(() => {
    jest.restoreAllMocks();
});

describe('InsetPressable', () => {
    it('is a button that shows an inset ring in its ink only while pressed', async () => {
        await render(
            <InsetPressable ink="accentText">
                <Text>Fix</Text>
            </InsetPressable>,
        );
        const button = screen.getByRole('button', { name: 'Fix' });
        const ring = { boxShadow: `inset 0 0 0 2px ${colors.accentText}` };

        expect(button).not.toHaveStyle(ring);

        await fireEvent(button, 'pressIn');

        expect(button).toHaveStyle(ring);

        await fireEvent(button, 'pressOut');

        expect(button).not.toHaveStyle(ring);
    });

    it('runs its action when pressed', async () => {
        const onPress = jest.fn();
        await render(
            <InsetPressable onPress={onPress}>
                <Text>Show all</Text>
            </InsetPressable>,
        );

        await fireEvent.press(screen.getByRole('button'));

        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('outlines itself on keyboard focus on web', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(
            <InsetPressable>
                <Text>Hex</Text>
            </InsetPressable>,
        );
        const button = screen.getByRole('button');
        const event = { currentTarget: { matches: () => true } };

        await fireEvent(button, 'focus', event);

        expect(button).toHaveStyle({ outlineWidth: 2, outlineColor: colors.structural });

        await fireEvent(button, 'blur', event);

        expect(button).not.toHaveStyle({ outlineWidth: 2 });
    });

    it('reaches past its edges on native and on web', async () => {
        const hitSlop = { top: 15, bottom: 15 };
        await render(<InsetPressable hitSlop={hitSlop} />);

        expect(screen.getByRole('button')).toHaveProp('hitSlop', hitSlop);

        jest.replaceProperty(Platform, 'OS', 'web');
        await screen.rerender(<InsetPressable hitSlop={hitSlop} />);

        expect(screen.getByTestId('hit-area', { includeHiddenElements: true })).toHaveStyle({
            top: -15,
            bottom: -15,
        });
    });
});
