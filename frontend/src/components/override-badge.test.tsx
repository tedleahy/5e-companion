import { render, screen } from '@testing-library/react-native';

import { colors } from '@/theme';

import { OverrideBadge } from './override-badge';

describe('OverrideBadge', () => {
    it('renders an 18-point card circle with an accent-text ring and pencil icon', async () => {
        await render(<OverrideBadge />);
        const badge = screen.getByTestId('override-badge', { includeHiddenElements: true });
        const pencil = screen.getByTestId('override-badge-pencil', { includeHiddenElements: true });

        expect(badge).toHaveStyle({
            width: 18,
            height: 18,
            borderRadius: 999,
            backgroundColor: colors.card,
            boxShadow: `0 0 0 1.5px ${colors.accentText}`,
        });

        expect(pencil).toHaveProp('d', 'M3 13l.8-3.2L10.5 3 13 5.5l-6.7 6.7z');

        expect(screen.queryByTestId('override-badge')).toBeNull();
    });

    it('pins to the upper-right corner when pinned', async () => {
        await render(<OverrideBadge pinned />);
        const badge = screen.getByTestId('override-badge', { includeHiddenElements: true });

        expect(badge).toHaveStyle({ position: 'absolute', top: -7, right: -7 });
    });
});
