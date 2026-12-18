import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { colors } from '@/theme';

import { ConditionButton, Mark, MarkButton } from './marks';

afterEach(() => {
    jest.restoreAllMocks();
});

describe('Mark', () => {
    it.each([
        ['ok', colors.structural, colors.structural],
        ['bad', colors.accent, colors.accentText],
        ['conc', colors.overprint, colors.overprint],
    ] as const)('styles the %s tone with card fill and matching ink', async (tone, border, ink) => {
        await render(<Mark label="Status" tone={tone} />);
        const text = screen.getByText('Status');

        expect(text).toHaveStyle({ color: ink });

        expect(text.parent).toHaveStyle({
            backgroundColor: colors.card,
            borderColor: border,
            borderWidth: 1.5,
        });
    });
});

describe('Mark with text the player typed', () => {
    it('wraps inside the space it has instead of running past it', async () => {
        await render(<Mark label="Strapped across the outside of my left boot" />);
        const text = screen.getByText(/^Strapped/);

        expect(text.props.numberOfLines).toBeUndefined();

        expect(text.parent).toHaveStyle({ maxWidth: '100%' });
    });
});

describe('MarkButton', () => {
    it.each([
        ['ok', colors.structural],
        ['bad', colors.accentText],
        ['conc', colors.overprint],
    ] as const)(
        'shows an inset press ring in its %s text ink and guarantees a 44-by-44 target even for a 1-char label',
        async (tone, pressInk) => {
            jest.replaceProperty(Platform, 'OS', 'web');
            await render(<MarkButton label="X" tone={tone} aria-label="X, open status" />);
            const button = screen.getByRole('button', { name: 'X, open status' });

            expect(button).toHaveStyle({ minWidth: 44 });

            await fireEvent(button, 'pressIn');

            expect(button).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${pressInk}` });

            await fireEvent(button, 'pressOut');

            expect(button).not.toHaveStyle({ boxShadow: `inset 0 0 0 2px ${pressInk}` });

            expect(button).toHaveProp('hitSlop', { top: 10, bottom: 10, left: 0, right: 0 });

            expect(
                StyleSheet.flatten(
                    screen.getByTestId('hit-area', { includeHiddenElements: true }).props.style,
                ),
            ).toMatchObject({ top: -11.5, bottom: -11.5 });
        },
    );

    it('renders a keyboard focus ring with no onPress handler', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const { rerender } = await render(
            <MarkButton label="Inspired" tone="ok" aria-label="Inspired, open status" />,
        );
        const button = screen.getByRole('button', { name: 'Inspired, open status' });

        await fireEvent(button, 'focus', { currentTarget: { matches: () => true } });

        expect(button).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });

        await rerender(
            <MarkButton
                label="Inspired"
                tone="ok"
                aria-label="Inspired, open status"
                onPlate={false}
            />,
        );

        expect(button).toHaveStyle({ outlineColor: colors.structural, outlineWidth: 2 });

        await fireEvent(button, 'blur');

        expect(button).not.toHaveStyle({ outlineWidth: 2 });
    });
});

describe('ConditionButton', () => {
    it('renders the dashed on-plate Condition button with plus artwork, dialog semantics, press ring, and focus ring', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<ConditionButton />);
        const button = screen.getByRole('button', {
            name: 'Condition. Open status: inspiration, conditions and exhaustion',
        });

        expect(button).toHaveProp('aria-haspopup', 'dialog');

        expect(button).toHaveProp('accessibilityState', { expanded: false });

        expect(button).toHaveStyle({
            borderStyle: 'dashed',
            borderColor: colors.onStructural,
        });

        expect(screen.getByText('Condition')).toBeOnTheScreen();

        expect(screen.getByTestId('condition-plus', { includeHiddenElements: true })).toHaveProp(
            'd',
            'M8 3v10M3 8h10',
        );

        expect(button).toHaveProp('hitSlop', { top: 10, bottom: 10, left: 0, right: 0 });

        await fireEvent(button, 'pressIn');

        expect(button).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.onStructural}` });

        await fireEvent(button, 'focus', { currentTarget: { matches: () => true } });

        expect(button).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });
    });
});
