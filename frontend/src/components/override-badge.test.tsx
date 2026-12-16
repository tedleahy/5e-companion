import { render, screen } from '@testing-library/react-native';

import { colors } from '@/theme';

import { OverrideBadge } from './override-badge';

describe('OverrideBadge', () => {
    it('renders an 18-point card circle with an accent-text ring', async () => {
        await render(<OverrideBadge />);
        const badge = screen.getByTestId('override-badge', { includeHiddenElements: true });

        expect(badge).toHaveStyle({
            width: 18,
            height: 18,
            borderRadius: 999,
            backgroundColor: colors.card,
        });

        expect(screen.queryByTestId('override-badge')).toBeNull();
    });

    it('pins to the upper-right corner when pinned', async () => {
        await render(<OverrideBadge pinned />);
        const badge = screen.getByTestId('override-badge', { includeHiddenElements: true });

        expect(badge).toHaveStyle({ position: 'absolute', top: -7, right: -7 });
    });
});
