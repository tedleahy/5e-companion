import { render, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { AbilityTiles } from './ability-tiles';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

describe('AbilityTiles', () => {
    it('shows all six abilities in order as three equal wash tiles, without buttons', async () => {
        await render(<AbilityTiles abilities={loadSheetFixture('thorn').abilities} />);
        const tiles = screen.getAllByTestId('ability-tile');

        expect(
            tiles.map((tile) =>
                within(tile)
                    .getAllByText(/./)
                    .map((text) => text.props.children),
            ),
        ).toEqual([
            ['Strength', '+4', '18'],
            ['Dexterity', '+1', '12'],
            ['Constitution', '+3', '16'],
            ['Intelligence', '+0', '10'],
            ['Wisdom', '+1', '13'],
            ['Charisma', '-1', '8'],
        ]);

        expect(screen.getByTestId('ability-tiles')).toHaveStyle({
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
        });

        for (const tile of tiles) {
            expect(tile).toHaveStyle({
                flexBasis: '28%',
                flexGrow: 1,
                backgroundColor: colors.wash,
                boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
            });
        }

        expect(within(tiles[0]).getByText('Strength')).toHaveStyle({
            color: colors.dim,
            fontSize: 10.5,
        });

        expect(within(tiles[0]).getByText('+4')).toHaveStyle({
            color: colors.structural,
            fontSize: 22,
        });

        expect(within(tiles[0]).getByText('18')).toHaveStyle({ color: colors.dim, fontSize: 11 });

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('reads each tile as one element on native, and as hidden text on web', async () => {
        const abilities = loadSheetFixture('alarra').abilities;
        await render(<AbilityTiles abilities={abilities} />);
        const tiles = screen.getAllByTestId('ability-tile');

        expect(tiles.map((tile) => tile.props.accessible)).toEqual([
            true,
            true,
            true,
            true,
            true,
            true,
        ]);

        expect(tiles.map((tile) => tile.props['aria-label'])).toEqual([
            'Strength +2, score 14',
            'Dexterity +0, score 10',
            'Constitution +2, score 14',
            'Intelligence +0, score 10',
            'Wisdom +4, score 18',
            'Charisma +1, score 12',
        ]);

        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<AbilityTiles abilities={abilities} />);

        expect(screen.getByText('Wisdom +4, score 18')).toBeOnTheScreen();

        expect(screen.queryByLabelText('Wisdom +4, score 18')).toBeNull();

        expect(screen.queryByText('Wisdom')).toBeNull();

        expect(screen.getByText('Wisdom', { includeHiddenElements: true })).toBeOnTheScreen();
    });

    it('shows dim dashes read out as not set when an ability score is missing', async () => {
        const abilities = loadSheetFixture('brenna').abilities.map((entry) => ({
            ...entry,
            score: null,
            modifier: null,
        }));
        await render(<AbilityTiles abilities={abilities} />);
        const [strength] = screen.getAllByTestId('ability-tile');

        expect(strength).toHaveAccessibleName('Strength not set');

        const dashes = within(strength).getAllByText('–');

        expect(dashes).toHaveLength(2);

        for (const dash of dashes) {
            expect(dash).toHaveStyle({ color: colors.dim });
        }
    });

    it('wraps to two equal columns when text is enlarged', async () => {
        await setFontScale(1.2);
        await render(<AbilityTiles abilities={loadSheetFixture('brenna').abilities} />);

        for (const tile of screen.getAllByTestId('ability-tile')) {
            expect(tile).toHaveStyle({ flexBasis: '40%', flexGrow: 1 });
        }
    });
});
