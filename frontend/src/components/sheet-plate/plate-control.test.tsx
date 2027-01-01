import { render, screen } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { activeCondition } from '@/test-utils/active-condition';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import type { Element } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { CompactSheetPlate } from './compact-sheet-plate';
import { SheetPlate } from './sheet-plate';
import { WideSheetPlate } from './wide-sheet-plate';

const BRENNA = loadSheetFixture('brenna');
const THORN = loadSheetFixture('thorn');

beforeEach(() => setWindow({ width: 844, height: 900, fontScale: 1 }));

/**
 * The name of every control on the plate, in reading order, with the status after a colon when a
 * mark says which it shows. Unnamed controls are null.
 */
function controls(): (string | null)[] {
    const walk = (element: Element): (string | null)[] => {
        const { role, accessibilityRole, dataSet } = element.props;
        const isControl = ['button', 'link'].includes(role ?? accessibilityRole);
        const name = [dataSet?.plateControl, dataSet?.plateStatus].filter(Boolean).join(':');
        return [
            ...(isControl ? [name || null] : []),
            ...element.children.flatMap((child) => (typeof child === 'string' ? [] : walk(child))),
        ];
    };
    return walk(screen.getByTestId('plate'));
}

describe('plate control names', () => {
    const RAIL = ['armor', 'initiative', 'speed', 'fourth-stat'];

    it.each<[string, CharacterSheet, string[]]>([
        ['Brenna', BRENNA, ['concentration', 'status:inspiration', 'condition']],
        ['Thorn', THORN, ['condition']],
    ])('match on every plate for %s', async (_name, sheet, marks) => {
        const { rerender } = await render(<SheetPlate sheet={sheet} testID="plate" />);

        expect(controls()).toEqual(['back', 'menu', 'hit-points', ...RAIL, ...marks, 'rest']);

        await rerender(<WideSheetPlate sheet={sheet} testID="plate" />);

        expect(controls()).toEqual(['back', ...marks, 'rest', 'menu', 'hit-points', ...RAIL]);

        await setWindow({ height: 390 });

        const shortMarks = marks.filter((mark) => mark !== 'status:inspiration');

        expect(controls()).toEqual(['back', ...shortMarks, 'hit-points', ...RAIL, 'rest', 'menu']);
    });

    it("leaves out what the phone's compact plate drops", async () => {
        await render(<CompactSheetPlate sheet={BRENNA} testID="plate" />);

        expect(controls()).toEqual(['back', 'concentration', 'condition', 'hit-points', 'armor']);
    });

    it('tells status marks apart, and the one that stands for several', async () => {
        const poisoned = activeCondition('poisoned', 'Poisoned');
        const sheet: CharacterSheet = { ...THORN, conditions: [poisoned], exhaustion_level: 2 };
        const statuses = () => controls().filter((name) => name?.startsWith('status'));

        for (const Plate of [SheetPlate, WideSheetPlate]) {
            await render(<Plate sheet={sheet} testID="plate" />);

            expect(statuses()).toEqual(['status:condition:poisoned', 'status:exhaustion']);

            await screen.unmount();
        }

        await render(<CompactSheetPlate sheet={sheet} testID="plate" />);

        expect(statuses()).toEqual(['status:several']);

        for (const [change, status] of [
            [{ exhaustion_level: 0 }, 'status:condition:poisoned'],
            [{ conditions: [] }, 'status:exhaustion'],
            [{ conditions: [], exhaustion_level: 0, inspiration: true }, 'status:inspiration'],
        ] as const) {
            await screen.rerender(
                <CompactSheetPlate
                    sheet={{ ...sheet, ...change } as CharacterSheet}
                    testID="plate"
                />,
            );

            expect(statuses()).toEqual([status]);
        }
    });
});
