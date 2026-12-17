import { render, screen, within } from '@testing-library/react-native';

import type { Attack } from '@/api/character-sheet';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { AttackTable } from './attack-table';

beforeEach(() => setFontScale(1));

/** The row for one attack, after the header. */
const row = (index: number) => screen.getAllByRole('row')[index + 1];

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

    const unknown: Attack = {
        ...loadSheetFixture('thorn').attacks[0],
        attack_bonus: null,
        damage: [
            { dice: '1d8', type: 'bludgeoning' },
            { dice: '1d6', type: 'fire' },
        ],
    };

    it('shows every damage roll', async () => {
        await render(<AttackTable attacks={[unknown]} />);

        expect(screen.getByText('1d8')).toBeOnTheScreen();

        expect(screen.getByText('1d6')).toBeOnTheScreen();

        expect(screen.getByText('fire')).toBeOnTheScreen();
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

        expect(screen.getAllByRole('row')[0]).toHaveStyle({ flexWrap: 'wrap' });
    });
});
