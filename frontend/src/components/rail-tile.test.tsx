import { fireEvent, render, screen } from '@testing-library/react-native';

import { colors } from '@/theme';

import { RailTile } from './rail-tile';

describe('RailTile', () => {
    it('renders the value and caption as a 44-tall card cutout button with an inset press ring', async () => {
        await render(<RailTile label="Initiative" value="+2" />);
        const tile = screen.getByRole('button', { name: '+2 Initiative' });

        expect(tile).toHaveStyle({ minHeight: 44, backgroundColor: colors.card });

        await fireEvent(tile, 'pressIn');

        expect(tile).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.structural}` });

        await fireEvent(tile, 'pressOut');

        expect(tile).not.toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.structural}` });
    });

    it('shows a dim dash and announces not set when value is null', async () => {
        await render(<RailTile label="Speed" value={null} />);

        expect(screen.getByRole('button', { name: 'Speed not set' })).toBeOnTheScreen();

        expect(screen.getByText('\u2013')).toHaveStyle({ color: colors.dim });
    });

    it('pins the override badge and says set by you when overridden', async () => {
        await render(<RailTile label="Speed" value="35" overridden />);

        expect(screen.getByRole('button', { name: '35 Speed, set by you' })).toBeOnTheScreen();

        expect(screen.getByTestId('override-badge', { includeHiddenElements: true })).toHaveStyle({
            position: 'absolute',
            top: -7,
            right: -7,
        });
    });
});
