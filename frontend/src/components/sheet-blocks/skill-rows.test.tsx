import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { savingThrowRows } from '@/characters/display';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { SkillRows, type SkillRowData } from './skill-rows';

beforeEach(() => setFontScale(1));

const hidden = { includeHiddenElements: true };

/** The skill or save each button shows, in order. */
const names = (rows: SkillRowData[]) =>
    screen
        .getAllByRole('button')
        .map((button, index) => within(button).queryByText(rows[index].name) && rows[index].name);

describe('SkillRows', () => {
    it('lists the rows in order as 44-tall buttons that say the rank', async () => {
        await render(<SkillRows rows={loadSheetFixture('vesper').skills} />);
        const buttons = screen.getAllByRole('button');
        const { skills } = loadSheetFixture('vesper');

        expect(buttons).toHaveLength(18);

        expect(names(skills)).toEqual(skills.map(({ name }) => name));

        expect(buttons[0]).toHaveAccessibleName('Acrobatics +3, not proficient');

        expect(buttons[0]).toHaveStyle({ minHeight: 44 });

        const investigation = screen.getByRole('button', { name: 'Investigation +9, expertise' });

        expect(within(investigation).getByText('Investigation')).toBeOnTheScreen();

        expect(within(investigation).getByText('+9')).toHaveStyle({ color: colors.structural });

        expect(within(investigation).getByTestId('rank-shape', hidden)).toBeOnTheScreen();
    });

    it('lists the six saving throws in order', async () => {
        const saves = savingThrowRows(loadSheetFixture('brenna').saving_throws);
        await render(<SkillRows rows={saves} />);

        expect(
            screen.getAllByRole('button').map((button) => button.props.accessibilityLabel),
        ).toEqual([
            'Strength +0, not proficient',
            'Dexterity +2, not proficient',
            'Constitution +2, not proficient',
            'Intelligence +1, not proficient',
            'Wisdom +4, proficient',
            'Charisma +7, proficient',
        ]);

        expect(names(saves)).toEqual(saves.map(({ name }) => name));
    });

    it('sets two equal columns', async () => {
        await render(<SkillRows rows={loadSheetFixture('thorn').skills} />);

        expect(screen.getByTestId('skill-rows')).toHaveStyle({
            flexDirection: 'row',
            flexWrap: 'wrap',
        });

        // Two of these fit across and three don't, and growing evenly makes them equal.
        for (const row of screen.getAllByRole('button')) {
            expect(row).toHaveStyle({ flexBasis: '40%', flexGrow: 1 });
        }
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

        const badge = within(medicine).getByTestId('override-badge', hidden);

        // The badge comes last, after the bonus.
        expect(badge.parent).toHaveTextContent('+9');

        expect(badge.parent?.children.at(-1)).toBe(badge);
    });

    it('puts the badge under its bonus only while the rows are too narrow for both', async () => {
        await render(<SkillRows rows={loadSheetFixture('alarra').skills} />);
        const layout = (width: number) =>
            fireEvent(screen.getByTestId('skill-rows'), 'layout', {
                nativeEvent: { layout: { width } },
            });
        const values = () => screen.getByTestId('override-badge', hidden).parent;

        // The block's inner width at 390, then at 720, then at 820, which only just has room.
        await layout(338);

        expect(values()).toHaveStyle({ flexDirection: 'row' });

        await layout(284);

        expect(values()).toHaveStyle({ flexDirection: 'column' });

        await layout(334);

        expect(values()).toHaveStyle({ flexDirection: 'row' });

        await layout(333);

        expect(values()).toHaveStyle({ flexDirection: 'column' });

        // Enlarged text has one column, so even a narrow block has room beside the bonus.
        await layout(284);
        await setFontScale(1.3);

        expect(values()).toHaveStyle({ flexDirection: 'row' });
    });

    it('brings every name closer to its rank only beside a scrollbar at 720', async () => {
        const { skills } = loadSheetFixture('alarra');
        await render(<SkillRows rows={skills} />);
        const gaps = async (width: number) => {
            await fireEvent(screen.getByTestId('skill-rows'), 'layout', {
                nativeEvent: { layout: { width } },
            });
            const margins = skills.map(
                ({ name }) => StyleSheet.flatten(screen.getByText(name).props.style).marginLeft,
            );
            return [...new Set(margins)];
        };

        // The block's inner width at 720 with a scrollbar, then without one.
        expect(await gaps(269)).toEqual([0]);

        expect(await gaps(284)).toEqual([5]);

        // Enlarged text has one column, so there's room to spare.
        await setFontScale(1.3);

        expect(await gaps(269)).toEqual([5]);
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
