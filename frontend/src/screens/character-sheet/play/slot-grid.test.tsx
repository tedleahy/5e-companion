import { render, screen } from '@testing-library/react-native';

import { setFontScale } from '@/test-utils/window';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

import { SlotGrid } from './slot-grid';

beforeEach(() => setFontScale(1));

const alarraSlots = loadSheetFixture('alarra')
    .resources.filter(({ kind }) => kind === 'spell_slots')
    .map((slot) => ({ ...slot, onChange: () => {}, failure: null }));

const levels = () => screen.getAllByTestId('slot-level');

describe('SlotGrid', () => {
    it("heads the grid with when the slots come back, then shows each level's pips", async () => {
        await render(<SlotGrid slots={alarraSlots} />);

        expect(screen.getByText('Spell slots')).toBeOnTheScreen();

        expect(screen.getByText('Long rest')).toBeOnTheScreen();

        const labels = levels().map((level) => level.children[0]);
        expect(labels[0]).toHaveTextContent('1st');

        expect(labels[1]).toHaveTextContent('2nd');

        expect(labels[2]).toHaveTextContent('3rd');

        expect(labels[3]).toHaveTextContent('4th');

        const controls = screen.getAllByRole('adjustable').map(({ props }) => ({
            name: props['aria-label'],
            value: props['aria-valuetext'],
        }));
        expect(controls).toEqual([
            { name: '1st-level slots', value: '3 of 4 left' },
            { name: '2nd-level slots', value: '3 of 3 left' },
            { name: '3rd-level slots', value: '2 of 3 left' },
            { name: '4th-level slots', value: '1 of 1 left' },
        ]);
    });

    it('has two columns of 44-tall levels, and one column of them at large text sizes', async () => {
        await render(<SlotGrid slots={alarraSlots} />);

        for (const level of levels()) {
            expect(level).toHaveStyle({ minHeight: 44, flexBasis: '40%' });
        }

        await setFontScale(1.3);

        expect(levels()[0]).toHaveStyle({ flexBasis: '40%' });

        await setFontScale(1.5);

        for (const level of levels()) expect(level).toHaveStyle({ flexBasis: '100%' });
    });

    it('keeps room in each column for its label and the longest row of pips', async () => {
        await render(<SlotGrid slots={alarraSlots} />);

        // A 28-point label, a gap of 10, then four 22-point pips 4 apart. Two that don't fit side by
        // side wrap into one column, instead of running into each other.
        for (const level of levels()) expect(level).toHaveStyle({ minWidth: 28 + 10 + 100 });

        await setFontScale(1.25);

        expect(levels()[0]).toHaveStyle({ minWidth: 35 + 10 + 100 });

        // Five pips or more are 20 points wide.
        const [first, ...rest] = alarraSlots;
        await setFontScale(1);
        await screen.rerender(<SlotGrid slots={[{ ...first, maximum: 5 }, ...rest]} />);

        expect(levels()[3]).toHaveStyle({ minWidth: 28 + 10 + 116 });
    });

    it.each([
        { maximum: null, count: '3/?' },
        { maximum: 2, count: '3/2' },
    ])('uses one column when a level needs a count of $count', async ({ maximum, count }) => {
        const [first, ...rest] = alarraSlots;
        await render(<SlotGrid slots={[{ ...first, maximum }, ...rest]} />);

        expect(screen.getByTestId('pool')).toHaveTextContent(`\u2212${count}+`);

        expect(
            screen.getByRole('button', { name: 'Spend 1 from 1st-level slots' }),
        ).toBeOnTheScreen();

        for (const level of levels()) expect(level).toHaveStyle({ flexBasis: '100%' });
    });

    it('lines the pips up past labels that grow with the text', async () => {
        await render(<SlotGrid slots={alarraSlots} />);

        expect(screen.getByText('1st')).toHaveStyle({ width: 28 });

        await setFontScale(2);

        expect(screen.getByText('1st')).toHaveStyle({ width: 56 });
    });

    it('draws a rule above it only when asked', async () => {
        await render(<SlotGrid slots={alarraSlots} />);

        expect(screen.getByTestId('slot-grid')).not.toHaveStyle({ borderTopWidth: 1.5 });

        await screen.rerender(<SlotGrid slots={alarraSlots} ruled />);

        expect(screen.getByTestId('slot-grid')).toHaveStyle({ borderTopWidth: 1.5 });
    });
});
