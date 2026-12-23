import { render, screen, within } from '@testing-library/react-native';

import type { Attack } from '@/api/character-sheet';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { AttackTable } from './attack-table';

beforeEach(() => setFontScale(1));

/** The row for one attack, after the header. */
const row = (index: number) => screen.getAllByRole('row')[index + 1];

/** The attack, hit and damage cells of one attack's row, in that order. */
const cells = (index: number) => row(index).children as ReturnType<typeof row>[];

describe('AttackTable', () => {
    it('heads the columns and lists the attacks in order, each as one element', async () => {
        await render(<AttackTable attacks={loadSheetFixture('brenna').attacks} />);

        expect(screen.getByLabelText('Attacks')).toHaveProp('role', 'table');

        expect(screen.getAllByRole('columnheader').map((header) => header.props.children)).toEqual([
            'Attack',
            'Hit',
            'Damage',
        ]);

        expect(screen.getAllByRole('row')).toHaveLength(6);

        for (const one of screen.getAllByRole('row')) expect(one).toHaveProp('accessible', true);

        const blade = within(row(0));

        expect(blade.getByText('Pact blade')).toBeOnTheScreen();

        expect(blade.getByText('Melee, 5 ft, finesse')).toHaveStyle({ color: colors.dim });

        expect(blade.getByText('+5')).toHaveStyle({ color: colors.structural });

        expect(blade.getByText('1d6+2')).toBeOnTheScreen();

        expect(blade.getByText('slashing')).toHaveStyle({ color: colors.dim });
    });

    it("shows a save's DC over its ability instead of a bonus", async () => {
        await render(<AttackTable attacks={loadSheetFixture('vesper').attacks} />);
        const sphere = within(row(3));

        expect(sphere.getByText('14')).toBeOnTheScreen();

        expect(sphere.getByText('Dex save')).toBeOnTheScreen();
    });

    it('puts each value in the cell under its own column', async () => {
        await render(<AttackTable attacks={loadSheetFixture('vesper').attacks} />);
        const [, hitHeader, damageHeader] = screen.getAllByRole('columnheader');

        // A bonus, then a save.
        for (const [index, texts] of [
            [2, ['Fire bolt120 ft', '+6', '2d10fire']],
            [3, [/^Flaming sphere/, '14Dex save', '2d6fire']],
        ] as const) {
            const [name, hit, damage, ...others] = cells(index);

            expect(others).toHaveLength(0);

            for (const [column, cell] of [name, hit, damage].entries()) {
                expect(cell).toHaveProp('role', 'cell');

                expect(cell).toHaveTextContent(texts[column]);
            }

            expect(hitHeader).toHaveStyle({ width: 44 });

            expect(hit).toHaveStyle({ width: 44 });

            expect(damageHeader).toHaveStyle({ width: 104 });

            expect(damage).toHaveStyle({ width: 104 });
        }
    });

    const unknown: Attack = {
        ...loadSheetFixture('thorn').attacks[0],
        attack_bonus: null,
        damage: [
            { dice: '1d8', type: 'bludgeoning' },
            { dice: '1d6', type: 'fire' },
        ],
    };

    it('shows every damage roll over its type', async () => {
        await render(<AttackTable attacks={[unknown]} />);

        // Each type comes under its own dice.
        expect(cells(0)[2]).toHaveTextContent('1d8bludgeoning1d6fire');
    });

    it('shows a dim dash that reads as not set for an unknown bonus or DC', async () => {
        await render(
            <AttackTable
                attacks={[unknown, { ...unknown, id: '2', save: { ability: 'wis', dc: null } }]}
            />,
        );

        for (const dash of screen.getAllByText('–')) {
            expect(dash).toHaveStyle({ color: colors.dim });
        }

        expect(screen.getByLabelText('Hit not set')).toBeOnTheScreen();

        expect(screen.getByLabelText('Wis save not set')).toBeOnTheScreen();
    });

    it('stacks the numbers under the name, with no header, when text is enlarged', async () => {
        await setFontScale(2);
        await render(<AttackTable attacks={loadSheetFixture('thorn').attacks} />);

        expect(screen.queryByRole('columnheader')).toBeNull();

        const [warhammer] = screen.getAllByRole('row');

        expect(warhammer).toHaveStyle({ flexWrap: 'wrap' });

        // Still one element, so a screen reader reads the numbers with their attack.
        expect(warhammer).toHaveProp('accessible', true);

        expect(warhammer).toHaveTextContent(/^Warhammer.*\+71d8\+6bludgeoning$/);
    });
});
