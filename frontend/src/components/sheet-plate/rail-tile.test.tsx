import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { RailTile } from './rail-tile';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

describe('RailTile', () => {
    it('renders the visible value and caption as a 44-tall card cutout button with an inset press ring', async () => {
        await render(<RailTile label="Initiative" value="+2" />);
        const tile = screen.getByRole('button', { name: '+2 Initiative' });

        expect(tile).toHaveStyle({ minHeight: 44, backgroundColor: colors.card });

        expect(screen.getByText('+2')).toBeOnTheScreen();

        expect(screen.getByText('Initiative')).toBeOnTheScreen();

        expect(screen.queryByTestId('override-badge', { includeHiddenElements: true })).toBeNull();

        await fireEvent(tile, 'pressIn');

        expect(tile).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.structural}` });

        await fireEvent(tile, 'pressOut');

        expect(tile).not.toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.structural}` });
    });

    it('keeps tiles equal at the default text size', async () => {
        await render(<RailTile label="Proficiency" value="+3" />);

        expect(screen.getByRole('button')).toHaveStyle({ flexBasis: 0 });

        expect(screen.getByText('Proficiency')).toHaveStyle({ fontSize: 10, lineHeight: 14 });
    });

    it('sizes the tile to its words at larger text sizes, and stops text growing at 1.4', async () => {
        await setFontScale(2);
        await render(<RailTile label="Proficiency" value="+3" />);

        expect(screen.getByRole('button')).toHaveStyle({ flexBasis: 'auto' });

        expect(screen.getByText('Proficiency')).toHaveStyle({
            fontSize: 10 * 1.4,
            lineHeight: 14 * 1.4,
        });

        expect(screen.getByText('+3')).toHaveStyle({ fontSize: 17 * 1.4, lineHeight: 19 * 1.4 });
    });

    it('shows a dim dash and announces not set when value is null', async () => {
        await render(<RailTile label="Speed" value={null} />);

        expect(screen.getByRole('button', { name: 'Speed not set' })).toBeOnTheScreen();

        expect(screen.getByText('\u2013')).toHaveStyle({ color: colors.dim });

        expect(screen.getByText('Speed')).toBeOnTheScreen();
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

    it('renders a keyboard focus ring with no onPress handler', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const { rerender } = await render(<RailTile label="Speed" value="30" />);
        const tile = screen.getByRole('button', { name: '30 Speed' });

        await fireEvent(tile, 'focus', { currentTarget: { matches: () => true } });

        expect(tile).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });

        await rerender(<RailTile label="Speed" value="30" onPlate={false} />);

        expect(tile).toHaveStyle({ outlineColor: colors.structural, outlineWidth: 2 });

        await fireEvent(tile, 'blur');

        expect(tile).not.toHaveStyle({ outlineWidth: 2 });
    });
});
