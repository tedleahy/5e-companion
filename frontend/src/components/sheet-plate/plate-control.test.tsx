import { render, screen } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import type { Element } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { CompactSheetPlate } from './compact-sheet-plate';
import { SheetPlate } from './sheet-plate';
import { WideSheetPlate } from './wide-sheet-plate';

const BRENNA = loadSheetFixture('brenna');
const THORN = loadSheetFixture('thorn');

beforeEach(() => setWindow({ width: 844, height: 900, fontScale: 1 }));

/** The name of every control on the plate, in reading order. Unnamed controls are null. */
function controls(): (string | null)[] {
    const walk = (element: Element): (string | null)[] => {
        const { role, accessibilityRole, dataSet } = element.props;
        const isControl = ['button', 'link'].includes(role ?? accessibilityRole);
        return [
            ...(isControl ? [dataSet?.plateControl ?? null] : []),
            ...element.children.flatMap((child) => (typeof child === 'string' ? [] : walk(child))),
        ];
    };
    return walk(screen.getByTestId('plate'));
}

describe('plate control names', () => {
    const RAIL = ['armor', 'initiative', 'speed', 'fourth-stat'];

    it.each<[string, CharacterSheet, string[]]>([
        ['Brenna', BRENNA, ['concentration', 'status', 'condition']],
        ['Thorn', THORN, ['condition']],
    ])('match on every plate for %s', async (_name, sheet, marks) => {
        const { rerender } = await render(<SheetPlate sheet={sheet} testID="plate" />);

        expect(controls()).toEqual(['back', 'menu', 'hit-points', ...RAIL, ...marks, 'rest']);

        await rerender(<WideSheetPlate sheet={sheet} testID="plate" />);

        expect(controls()).toEqual(['back', ...marks, 'rest', 'menu', 'hit-points', ...RAIL]);

        await setWindow({ height: 390 });

        expect(controls()).toEqual(['back', marks[0], 'hit-points', ...RAIL, 'rest', 'menu']);
    });

    it("leaves out what the phone's compact plate drops", async () => {
        await render(<CompactSheetPlate sheet={BRENNA} testID="plate" />);

        expect(controls()).toEqual(['back', 'concentration', 'hit-points', 'armor']);
    });
});
