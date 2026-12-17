import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { SkillRows } from './skill-rows';

beforeEach(() => setFontScale(1));

const hidden = { includeHiddenElements: true };

describe('SkillRows', () => {
    it('lists the rows in order as 44-tall buttons that say the rank', async () => {
        await render(<SkillRows rows={loadSheetFixture('vesper').skills} />);
        const buttons = screen.getAllByRole('button');

        expect(buttons).toHaveLength(18);

        expect(buttons[0]).toHaveAccessibleName('Acrobatics +3');

        expect(buttons[0]).toHaveStyle({ minHeight: 44 });

        const investigation = screen.getByRole('button', { name: 'Investigation +9, expertise' });

        expect(within(investigation).getByText('Investigation')).toBeOnTheScreen();

        expect(within(investigation).getByText('+9')).toHaveStyle({ color: colors.structural });

        expect(within(investigation).getByTestId('rank-shape', hidden)).toBeOnTheScreen();
    });

    it('names half ranks and proficiency', async () => {
        await render(<SkillRows rows={loadSheetFixture('thorn').skills} />);

        expect(
            screen.getByRole('button', { name: 'Stealth +3, half proficient' }),
        ).toBeOnTheScreen();

        expect(screen.getAllByRole('button', { name: /, proficient$/ }).length).toBeGreaterThan(0);
    });

    it('badges only an overridden bonus', async () => {
        await render(<SkillRows rows={loadSheetFixture('alarra').skills} />);
        const medicine = screen.getByRole('button', {
            name: 'Medicine +9, proficient, set by you',
        });

        expect(screen.getAllByTestId('override-badge', hidden)).toHaveLength(1);

        expect(within(medicine).getByTestId('override-badge', hidden)).toBeOnTheScreen();
    });

    it('shows a dim dash for an unknown bonus', async () => {
        await render(
            <SkillRows
                rows={[
                    {
                        key: 'wis',
                        name: 'Wisdom',
                        rank: 'proficient',
                        bonus: { value: null, calculated: null, override: null },
                    },
                ]}
            />,
        );

        expect(
            screen.getByRole('button', { name: 'Wisdom not set, proficient' }),
        ).toBeOnTheScreen();

        expect(screen.getByText('–')).toHaveStyle({ color: colors.dim });
    });

    it('rules every row but the first in each of two columns, and one column when text is enlarged', async () => {
        await render(<SkillRows rows={loadSheetFixture('thorn').skills} />);
        const ruled = () =>
            screen
                .getAllByRole('button')
                .map((row) => StyleSheet.flatten(row.props.style).borderTopWidth === 1.5);

        expect(ruled().slice(0, 4)).toEqual([false, false, true, true]);

        await setFontScale(1.3);

        expect(ruled().slice(0, 4)).toEqual([false, true, true, true]);
    });
});
