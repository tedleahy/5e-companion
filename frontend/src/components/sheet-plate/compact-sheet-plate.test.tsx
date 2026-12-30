import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { activeCondition } from '@/test-utils/active-condition';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { withSurfaces } from '@/test-utils/with-surfaces';
import { colors, dropShadow } from '@/theme';

import { CompactSheetPlate } from './compact-sheet-plate';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

describe('CompactSheetPlate', () => {
    it('drops the word temp when text is enlarged, but still announces it', async () => {
        await setFontScale(1.15);
        await render(<CompactSheetPlate sheet={loadSheetFixture('brenna')} />);

        expect(screen.getByText('+5')).toBeOnTheScreen();

        expect(screen.queryByText('+5 temp')).toBeNull();

        expect(
            screen.getByRole('button', {
                name: '31/44 +5 temp hit points. Open the hit point pad',
            }),
        ).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: /^Concentrating on Hex/ })).toBeOnTheScreen();
    });

    it('leaves out the status mark above a text size of 1.3', async () => {
        await setFontScale(1.5);
        await render(<CompactSheetPlate sheet={loadSheetFixture('brenna')} />);

        expect(screen.queryByRole('button', { name: /^Concentrating on Hex/ })).toBeNull();
    });

    it('renders Back to /, first name, concentration mark, compact HP with temp, and compact AC', async () => {
        const brenna = loadSheetFixture('brenna');
        const onConcentrationPress = jest.fn();
        const openSurface = jest.fn();
        const onArmorPress = jest.fn();

        await render(
            withSurfaces(
                <CompactSheetPlate
                    sheet={brenna}
                    onConcentrationPress={onConcentrationPress}
                    onArmorPress={onArmorPress}
                />,
                openSurface,
            ),
        );

        const back = screen.getByRole('link', { name: 'Back to characters' });

        expect(back).toBeOnTheScreen();

        expect(back).toHaveProp('href', '/');

        const heading = screen.getByRole('heading', { name: 'Brenna' });

        expect(heading).toHaveProp('aria-level', 1);

        expect(heading).toHaveStyle({ minWidth: 48 });

        const conc = screen.getByRole('button', { name: 'Concentrating on Hex, open Hex' });

        expect(conc).toHaveStyle({
            borderColor: colors.overprint,
            minWidth: 44,
            alignSelf: 'center',
        });

        await fireEvent.press(conc);

        expect(onConcentrationPress).toHaveBeenCalledTimes(1);

        const hp = screen.getByRole('button', { name: /31\/44 \+5 temp/ });

        expect(hp).toHaveProp('aria-haspopup', 'dialog');

        expect(screen.getByText('+5 temp')).toHaveStyle({ color: colors.overprint });

        await fireEvent.press(hp);

        expect(openSurface.mock.calls).toEqual([['hit-points', undefined]]);

        const ac = screen.getByRole('button', { name: '13 AC, armor class' });

        expect(ac).toHaveStyle({ width: 36, height: 36, flexShrink: 0 });

        await fireEvent.press(ac);

        expect(onArmorPress).toHaveBeenCalledTimes(1);
    });

    it('constrains long status names and preserves a 44-point target for short names', async () => {
        const brenna = loadSheetFixture('brenna');
        brenna.concentration = {
            effect_id: 'long-conc',
            name: 'Protection from energy and other elemental hazards',
            spell_path_id: null,
        };

        const { rerender } = await render(<CompactSheetPlate sheet={brenna} />);

        const longMark = screen.getByRole('button', {
            name: /Protection from energy and other elemental hazards/,
        });

        expect(longMark).toHaveStyle({ flexShrink: 1, maxWidth: 112, minWidth: 44 });

        brenna.conditions = [activeCondition('x', 'X')];
        await rerender(<CompactSheetPlate sheet={{ ...brenna }} />);

        expect(screen.getByRole('button', { name: 'X, open status' })).toHaveStyle({
            minWidth: 44,
        });
    });

    it('picks at most one status mark in priority order: bad, then conc, then ok', async () => {
        const brenna = loadSheetFixture('brenna');
        brenna.conditions = [activeCondition('poisoned', 'Poisoned')];
        brenna.exhaustion_level = 2;

        const { rerender } = await render(<CompactSheetPlate sheet={brenna} />);

        // Two bad marks (Poisoned + Exhaustion 2) collapse to "Poisoned +1".
        expect(screen.getByText('Poisoned +1')).toBeOnTheScreen();

        expect(screen.queryByText('Hex')).not.toBeOnTheScreen();

        expect(screen.queryByText('Inspired')).not.toBeOnTheScreen();

        // One bad mark (only Exhaustion 2) shows it directly.
        brenna.conditions = [];
        await rerender(<CompactSheetPlate sheet={{ ...brenna }} />);

        expect(screen.getByText('Exhaustion 2')).toBeOnTheScreen();

        // No bad marks, still concentrating on Hex -> shows Hex.
        brenna.exhaustion_level = 0;
        await rerender(<CompactSheetPlate sheet={{ ...brenna }} />);

        expect(screen.getByText('Hex')).toBeOnTheScreen();

        // No bad marks and no concentration, still inspired -> shows Inspired.
        brenna.concentration = null;
        await rerender(<CompactSheetPlate sheet={{ ...brenna }} />);

        expect(screen.getByText('Inspired')).toBeOnTheScreen();

        // None active -> no status mark.
        brenna.inspiration = false;
        await rerender(<CompactSheetPlate sheet={{ ...brenna }} />);

        expect(screen.queryByText('Inspired')).not.toBeOnTheScreen();
    });

    it.each([
        ['null values', { current: null, maximum: null, temporary: 0 }],
        ['zero maximum', { current: 0, maximum: 0, temporary: 0 }],
    ] as const)(
        'shows a dim en dash when hit points are unset (%s) and toggles bottom shadow with attached',
        async (_label, hp) => {
            const thorn = loadSheetFixture('thorn');
            thorn.hit_points = hp;

            const { rerender } = await render(
                <CompactSheetPlate sheet={thorn} headingLevel={3} testID="compact-plate" />,
            );

            expect(screen.getByRole('heading', { name: 'Thorn' })).toHaveProp('aria-level', 3);

            expect(screen.getByRole('button', { name: /Hit points not set/ })).toBeOnTheScreen();

            expect(screen.getByText('–')).toHaveStyle({ color: colors.dim });

            expect(screen.getByTestId('compact-plate')).not.toHaveStyle({
                boxShadow: dropShadow(5, 'accent'),
            });

            await rerender(
                <CompactSheetPlate sheet={thorn} attached={false} testID="compact-plate" />,
            );

            expect(screen.getByTestId('compact-plate')).toHaveStyle({
                boxShadow: dropShadow(5, 'accent'),
            });
        },
    );

    it('renders keyboard focus rings on Back and compact HP with no handlers', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const brenna = loadSheetFixture('brenna');
        await render(<CompactSheetPlate sheet={brenna} />);

        for (const control of [
            screen.getByRole('link', { name: 'Back to characters' }),
            screen.getByRole('button', { name: /31\/44 \+5 temp/ }),
        ]) {
            await fireEvent(control, 'focus', { currentTarget: { matches: () => true } });

            expect(control).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });

            await fireEvent(control, 'blur');

            expect(control).not.toHaveStyle({ outlineWidth: 2 });
        }
    });
});
