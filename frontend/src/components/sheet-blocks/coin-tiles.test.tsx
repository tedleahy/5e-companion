import { render, screen, within } from '@testing-library/react-native';

import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { CoinTiles } from './coin-tiles';

beforeEach(() => setFontScale(1));

const hidden = { includeHiddenElements: true };

describe('CoinTiles', () => {
    it('has a button per coin from copper to platinum, zero included', async () => {
        await render(<CoinTiles money={loadSheetFixture('brenna').money} />);
        const tiles = screen.getAllByRole('button');

        expect(
            tiles.map((tile) =>
                within(tile)
                    .getAllByText(/./)
                    .map((text) => text.props.children),
            ),
        ).toEqual([
            [5, 'Copper'],
            [30, 'Silver'],
            [0, 'Electrum'],
            [112, 'Gold'],
            [2, 'Platinum'],
        ]);

        for (const [index, name] of [
            '5 Copper',
            '30 Silver',
            '0 Electrum',
            '112 Gold',
            '2 Platinum',
        ].entries()) {
            expect(tiles[index]).toHaveAccessibleName(name);

            expect(tiles[index]).toHaveStyle({
                minHeight: 52,
                flexGrow: 1,
                flexBasis: 0,
                backgroundColor: colors.wash,
                boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
            });
        }

        expect(screen.queryByTestId('coin-spacer', { includeHiddenElements: true })).toBeNull();

        expect(screen.getByText('112')).toHaveStyle({ color: colors.structural });

        expect(screen.getByText('Gold')).toHaveStyle({ color: colors.dim });
    });

    it('wraps to rows of three equal tiles when text is enlarged', async () => {
        await setFontScale(2);
        await render(<CoinTiles money={loadSheetFixture('brenna').money} />);

        // Three of these fit across and four don't. The spacer takes the sixth place, so the last
        // two don't grow wider than the rest.
        const spacer = screen.getByTestId('coin-spacer', { includeHiddenElements: true });

        for (const tile of [...screen.getAllByRole('button'), spacer]) {
            expect(tile).toHaveStyle({ flexBasis: '30%', flexGrow: 1 });
        }
    });

    it('wraps for a six-digit count, but fits five digits five across', async () => {
        const { money } = loadSheetFixture('brenna');
        await render(<CoinTiles money={{ ...money, copper: 99999 }} />);

        expect(screen.getAllByRole('button')[0]).toHaveStyle({ flexBasis: 0 });

        await screen.rerender(<CoinTiles money={{ ...money, copper: 100000 }} />);

        const tiles = [...screen.getAllByRole('button'), screen.getByTestId('coin-spacer', hidden)];

        for (const tile of tiles) expect(tile).toHaveStyle({ flexBasis: '30%', minWidth: 64 });
    });

    it('keeps enlarged tiles wide enough for the widest name or count', async () => {
        const { money } = loadSheetFixture('brenna');
        await setFontScale(2);
        await render(<CoinTiles money={money} />);

        // Wider than a third of the block at 720, so two go across there. Three still fit at 360.
        expect(screen.getAllByRole('button')[0]).toHaveStyle({ minWidth: 92 });

        await screen.rerender(<CoinTiles money={{ ...money, gold: 12345 }} />);

        const tiles = [...screen.getAllByRole('button'), screen.getByTestId('coin-spacer', hidden)];

        for (const tile of tiles) expect(tile).toHaveStyle({ minWidth: 104 });
    });
});
