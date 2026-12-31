import { fireEvent, render, screen } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { activeCondition } from '@/test-utils/active-condition';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { withSurfaces } from '@/test-utils/with-surfaces';

import { CompactStatusMark } from './compact-status-mark';

const BRENNA = loadSheetFixture('brenna');
const CONDITION = /^Condition\. Open status/;
const HEX = /^Concentrating on Hex/;

beforeEach(() => setFontScale(1));

describe('CompactStatusMark', () => {
    // Frames 71, t76 and t84.
    it.each<[string, Partial<CharacterSheet>, number, RegExp | null, boolean]>([
        ['a plus beside Hex', {}, 1.3, HEX, false],
        ['only the plus above 1.3 times text', {}, 1.31, null, false],
        [
            'the whole control with no mark',
            { concentration: null, inspiration: false },
            1.3,
            null,
            true,
        ],
        [
            'only the plus with no mark above 1.3',
            { concentration: null, inspiration: false },
            1.31,
            null,
            false,
        ],
    ])('has %s, which opens Status', async (_what, change, fontScale, mark, hasWord) => {
        const open = jest.fn();
        await setFontScale(fontScale);
        await render(withSurfaces(<CompactStatusMark sheet={{ ...BRENNA, ...change }} />, open));

        expect(screen.queryAllByRole('button', { name: HEX })).toHaveLength(mark ? 1 : 0);

        expect(screen.queryAllByText('Condition')).toHaveLength(hasWord ? 1 : 0);

        const condition = screen.getByRole('button', { name: CONDITION });
        if (!hasWord) {
            expect(condition).toHaveStyle({ width: 28, height: 28 });

            // 28 points and 8 on each side make 44.
            expect(condition).toHaveProp('hitSlop', 8);
        }

        await fireEvent.press(condition);

        expect(open.mock.calls).toEqual([['status', undefined]]);
    });

    it('opens Status from the mark for several conditions as a control of its own', async () => {
        const open = jest.fn();
        const sheet = {
            ...BRENNA,
            conditions: [activeCondition('poisoned', 'Poisoned')],
            exhaustion_level: 1,
        };
        await render(withSurfaces(<CompactStatusMark sheet={sheet} />, open));
        await fireEvent.press(screen.getByRole('button', { name: /^Poisoned \+1\./ }));

        expect(open.mock.calls).toEqual([['status', 'several']]);
    });
});
