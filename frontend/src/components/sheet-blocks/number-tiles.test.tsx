import { render, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { castingTiles, passiveTiles } from '@/characters/display';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { NumberTiles } from './number-tiles';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

describe('NumberTiles', () => {
    it('shows each value over its caption, in three equal tiles across', async () => {
        const [pactMagic] = loadSheetFixture('brenna').spellcasting;
        await render(<NumberTiles tiles={castingTiles(pactMagic)} />);
        const tiles = screen.getAllByTestId('number-tile');

        expect(
            tiles.map((tile) =>
                within(tile)
                    .getAllByText(/./)
                    .map((text) => text.props.children),
            ),
        ).toEqual([
            ['Cha', 'Ability'],
            ['15', 'Save DC'],
            ['+7', 'Attack'],
        ]);

        expect(tiles[0].parent).toHaveStyle({ flexDirection: 'row' });

        for (const tile of tiles) {
            expect(tile).toHaveStyle({
                flex: 1,
                backgroundColor: colors.wash,
                boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
            });
        }

        expect(screen.getByText('15')).toHaveStyle({ color: colors.structural, fontSize: 15 });

        expect(screen.getByText('Save DC')).toHaveStyle({ color: colors.dim, fontSize: 10 });
    });

    it('reads each tile as one thing, caption first, and offers nothing to press', async () => {
        await render(<NumberTiles tiles={passiveTiles(loadSheetFixture('alarra').passives)} />);
        const tiles = screen.getAllByTestId('number-tile');

        expect(tiles.map((tile) => tile.props.accessible)).toEqual([true, true, true]);

        expect(tiles.map((tile) => tile.props['aria-label'])).toEqual([
            'Perception 14',
            'Investigation 10',
            'Insight 17',
        ]);

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('shows a dim dash read out as not set for an unknown value', async () => {
        await render(
            <NumberTiles
                tiles={passiveTiles({ perception: null, investigation: 10, insight: 14 })}
            />,
        );
        const [perception, investigation] = screen.getAllByTestId('number-tile');

        expect(perception).toHaveAccessibleName('Perception not set');

        expect(within(perception).getByText('–')).toHaveStyle({ color: colors.dim });

        expect(investigation).toHaveAccessibleName('Investigation 10');
    });

    describe('on the web, which ignores a label on an element with no role', () => {
        beforeEach(() => {
            jest.replaceProperty(Platform, 'OS', 'web');
        });

        it('says each tile as hidden text and hides what it shows', async () => {
            await render(
                <NumberTiles
                    tiles={passiveTiles({ perception: null, investigation: 10, insight: 14 })}
                />,
            );

            expect(screen.getByText('Perception not set')).toBeOnTheScreen();

            expect(screen.getByText('Investigation 10')).toBeOnTheScreen();

            expect(screen.queryByLabelText('Investigation 10')).toBeNull();

            expect(screen.queryByText('–')).toBeNull();

            expect(screen.queryByText('Investigation')).toBeNull();

            expect(
                screen.getByText('Investigation', { includeHiddenElements: true }),
            ).toBeOnTheScreen();
        });
    });

    it('leaves room for "Save DC" on one line in half of a 1280-point desktop column', async () => {
        const [pactMagic] = loadSheetFixture('brenna').spellcasting;
        await render(<NumberTiles tiles={castingTiles(pactMagic)} />);

        // Beside a 15-point scrollbar the tile is 44 points wide, and the caption needs 39 of them.
        expect(screen.getAllByTestId('number-tile')[1]).toHaveStyle({ paddingHorizontal: 2 });
    });

    it('stacks the tiles when text is enlarged, so a long caption keeps its row', async () => {
        await setFontScale(1.15);
        await render(<NumberTiles tiles={passiveTiles(loadSheetFixture('alarra').passives)} />);

        expect(screen.getAllByTestId('number-tile')[0].parent).toHaveStyle({
            flexDirection: 'column',
        });
    });
});
