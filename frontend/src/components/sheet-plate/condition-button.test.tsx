import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { colors } from '@/theme';

import { ConditionButton } from './condition-button';

afterEach(() => {
    jest.restoreAllMocks();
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
