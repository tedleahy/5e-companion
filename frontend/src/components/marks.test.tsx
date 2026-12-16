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

describe('MarkButton', () => {
    it('shows an inset press ring in its tone ink and extends its hit area to 44 tall', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(
            <MarkButton
                label="Concentrating: Hex"
                tone="conc"
                aria-label="Concentrating: Hex, open Hex"
            />,
        );
        const button = screen.getByRole('button', { name: 'Concentrating: Hex, open Hex' });

        await fireEvent(button, 'pressIn');

        expect(button).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.overprint}` });

        await fireEvent(button, 'pressOut');

        expect(button).not.toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.overprint}` });

        expect(button).toHaveProp('hitSlop', { top: 10, bottom: 10, left: 0, right: 0 });

        expect(
            StyleSheet.flatten(
                screen.getByTestId('hit-area', { includeHiddenElements: true }).props.style,
            ),
        ).toMatchObject({ top: -11.5, bottom: -11.5 });
    });
});

describe('ConditionButton', () => {
    it('renders the dashed on-plate Condition button with dialog semantics and press ring', async () => {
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

        expect(button).toHaveProp('hitSlop', { top: 10, bottom: 10, left: 0, right: 0 });

        await fireEvent(button, 'pressIn');

        expect(button).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.onStructural}` });
    });
});
