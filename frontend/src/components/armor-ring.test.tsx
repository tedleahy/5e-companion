import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, Platform, StyleSheet } from 'react-native';

import { colors, offsetShadow } from '@/theme';

import { ArmorRing } from './armor-ring';

const originalWindow = Dimensions.get('window');

/** Sets the system text size, where 1 is the default and Android's largest is 2. */
async function setFontScale(fontScale: number) {
    await act(async () => Dimensions.set({ window: { ...originalWindow, fontScale } }));
}

afterEach(async () => {
    jest.restoreAllMocks();
    await act(async () => Dimensions.set({ window: originalWindow }));
});

describe('ArmorRing', () => {
    it('renders a 46-point button with a 3-point shadow and sinks while pressed', async () => {
        await render(<ArmorRing value={13} />);
        const ring = screen.getByRole('button', { name: '13 AC, armor class' });

        expect(ring).toHaveStyle({
            width: 46,
            height: 46,
            boxShadow: offsetShadow(3, 'accent'),
        });

        expect(screen.queryByTestId('override-badge', { includeHiddenElements: true })).toBeNull();

        await fireEvent(ring, 'pressIn');

        expect(ring).toHaveStyle({ transform: [{ translateX: 3 }, { translateY: 3 }] });

        await fireEvent(ring, 'pressOut');

        expect(ring).toHaveStyle({ boxShadow: offsetShadow(3, 'accent') });
    });

    it('renders the compact 36-point ring with 4-point hit slop to reach 44 by 44', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<ArmorRing value={15} size="compact" />);
        const ring = screen.getByRole('button', { name: '15 AC, armor class' });

        expect(ring).toHaveStyle({
            width: 36,
            height: 36,
            boxShadow: offsetShadow(2, 'accent'),
        });

        expect(ring).toHaveProp('hitSlop', 4);

        expect(
            StyleSheet.flatten(
                screen.getByTestId('hit-area', { includeHiddenElements: true }).props.style,
            ),
        ).toMatchObject({ top: -6, right: -6, bottom: -6, left: -6 });
    });

    it('pins the override badge and says set by you when overridden', async () => {
        await render(<ArmorRing value={19} overridden />);

        expect(
            screen.getByRole('button', { name: '19 AC, armor class set by you' }),
        ).toBeOnTheScreen();

        expect(screen.getByTestId('override-badge', { includeHiddenElements: true })).toHaveStyle({
            position: 'absolute',
            top: -7,
            right: -7,
        });
    });

    it('shows a dim dash and announces AC not set when value is null', async () => {
        await render(<ArmorRing value={null} />);

        expect(screen.getByRole('button', { name: 'AC not set, armor class' })).toBeOnTheScreen();

        expect(screen.getByText('\u2013')).toHaveStyle({ color: colors.dim });
    });

    it.each([
        ['default', 17, 17, 10],
        ['compact', 13, 13, 9],
    ] as const)(
        'caps the %s ring text and its line spacing at 1.3 times',
        async (size, valueFont, valueLine, captionLine) => {
            await setFontScale(1);
            await render(<ArmorRing value={13} size={size} />);
            const value = screen.getByText('13');
            const caption = screen.getByText('AC');

            expect(value).toHaveStyle({ fontSize: valueFont, lineHeight: valueLine });

            expect(caption).toHaveStyle({ fontSize: 8, lineHeight: captionLine });

            await setFontScale(2);

            expect(value).toHaveStyle({ fontSize: valueFont * 1.3, lineHeight: valueLine * 1.3 });

            expect(caption).toHaveStyle({ fontSize: 8 * 1.3, lineHeight: captionLine * 1.3 });

            // The system must not scale the text a second time.
            expect(value).toHaveProp('allowFontScaling', false);

            expect(caption).toHaveProp('allowFontScaling', false);
        },
    );

    it('renders a keyboard focus ring with no onPress handler', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const { rerender } = await render(<ArmorRing value={13} />);
        const ring = screen.getByRole('button', { name: '13 AC, armor class' });

        await fireEvent(ring, 'focus', { currentTarget: { matches: () => true } });

        expect(ring).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });

        await rerender(<ArmorRing value={13} onPlate={false} />);

        expect(ring).toHaveStyle({ outlineColor: colors.structural, outlineWidth: 2 });

        await fireEvent(ring, 'blur');

        expect(ring).not.toHaveStyle({ outlineWidth: 2 });
    });
});
