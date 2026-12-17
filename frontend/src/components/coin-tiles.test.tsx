import { render, screen, within } from '@testing-library/react-native';

import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { CoinTiles } from './coin-tiles';

beforeEach(() => setFontScale(1));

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

        expect(tiles[3]).toHaveStyle({
            minHeight: 52,
            flexBasis: 0,
            backgroundColor: colors.wash,
            boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
        });

        expect(screen.getByText('112')).toHaveStyle({ color: colors.structural });

        expect(screen.getByText('Gold')).toHaveStyle({ color: colors.dim });
    });

    it('sizes tiles to their words, wrapping, when text is enlarged', async () => {
        await setFontScale(2);
        await render(<CoinTiles money={loadSheetFixture('brenna').money} />);

        expect(screen.getAllByRole('button')[0]).toHaveStyle({ flexBasis: 'auto' });
    });
});
