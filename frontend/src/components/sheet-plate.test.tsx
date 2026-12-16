import { fireEvent, render, screen } from '@testing-library/react-native';

import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { colors, dropShadow } from '@/theme';

import { CompactSheetPlate, SheetPlate } from './sheet-plate';

describe('SheetPlate', () => {
    it('renders identity, vitals, spell save rail, and marks for a spellcaster', async () => {
        const brenna = loadSheetFixture('brenna');
        const handlers = {
            onMenuPress: jest.fn(),
            onVitalsPress: jest.fn(),
            onArmorPress: jest.fn(),
            onInitiativePress: jest.fn(),
            onSpeedPress: jest.fn(),
            onFourthTilePress: jest.fn(),
            onConcentrationPress: jest.fn(),
            onStatusPress: jest.fn(),
            onRestPress: jest.fn(),
        };

        await render(<SheetPlate sheet={brenna} {...handlers} />);

        const back = screen.getByRole('link', { name: 'Back to characters' });

        expect(back).toBeOnTheScreen();

        const heading = screen.getByRole('heading', { name: 'Brenna Duskhollow' });

        expect(heading).toHaveProp('aria-level', 1);

        const subtitle = screen.getByText('Half-elf warlock 6, the Fiend');

        expect(subtitle).toBeOnTheScreen();

        expect(subtitle).not.toHaveProp('numberOfLines', 1);

        expect(screen.getByText('B', { includeHiddenElements: true })).toBeOnTheScreen();

        expect(screen.getByText('6', { includeHiddenElements: true })).toBeOnTheScreen();

        const menu = screen.getByRole('button', { name: 'Sheet menu' });

        expect(menu).toHaveProp('aria-haspopup', 'dialog');

        expect(menu).toHaveProp('accessibilityState', { expanded: false });

        await fireEvent.press(menu);

        expect(handlers.onMenuPress).toHaveBeenCalledTimes(1);

        const vitals = screen.getByRole('button', { name: /31\/44 hit points/ });
        await fireEvent.press(vitals);

        expect(handlers.onVitalsPress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: '13 AC, armor class' }));

        expect(handlers.onArmorPress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: '+2 Initiative' }));

        expect(handlers.onInitiativePress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: '30 Speed' }));

        expect(handlers.onSpeedPress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: '15 Spell save' }));

        expect(handlers.onFourthTilePress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: 'Concentrating: Hex, open Hex' }));

        expect(handlers.onConcentrationPress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: 'Inspired, open status' }));

        expect(handlers.onStatusPress).toHaveBeenCalledTimes(1);

        await fireEvent.press(
            screen.getByRole('button', {
                name: 'Condition. Open status: inspiration, conditions and exhaustion',
            }),
        );

        expect(handlers.onStatusPress).toHaveBeenCalledTimes(2);

        const rest = screen.getByRole('button', { name: 'Rest' });

        expect(rest).toHaveStyle({ marginLeft: 'auto', backgroundColor: colors.accent });

        await fireEvent.press(rest);

        expect(handlers.onRestPress).toHaveBeenCalledTimes(1);
    });

    it('shows Proficiency instead of Spell save when the character has no spellcasting', async () => {
        const thorn = loadSheetFixture('thorn');
        await render(<SheetPlate sheet={thorn} />);

        expect(screen.getByRole('button', { name: '+3 Proficiency' })).toBeOnTheScreen();

        expect(screen.queryByText('Spell save')).not.toBeOnTheScreen();
    });

    it('shows active conditions and exhaustion as bad marks before concentration and inspiration', async () => {
        const brenna = loadSheetFixture('brenna');
        brenna.conditions = [
            { key: 'poisoned', name: 'Poisoned', instances: 1 },
            { key: 'prone', name: 'Prone', instances: 1 },
        ];
        brenna.exhaustion_level = 2;

        await render(<SheetPlate sheet={brenna} />);

        const poisoned = screen.getByRole('button', { name: 'Poisoned, open status' });
        const prone = screen.getByRole('button', { name: 'Prone, open status' });
        const exhaustion = screen.getByRole('button', { name: 'Exhaustion 2, open status' });

        expect(poisoned).toHaveStyle({ borderColor: colors.accent });

        expect(prone).toHaveStyle({ borderColor: colors.accent });

        expect(exhaustion).toHaveStyle({ borderColor: colors.accent });

        expect(
            screen.getByRole('button', { name: 'Concentrating: Hex, open Hex' }),
        ).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: 'Inspired, open status' })).toBeOnTheScreen();
    });

    it('surfaces overrides on the armor ring and rail tiles, and supports custom headingLevel', async () => {
        const alarra = loadSheetFixture('alarra');
        alarra.initiative.override = 2;
        alarra.initiative.value = 2;

        await render(<SheetPlate sheet={alarra} headingLevel={3} />);

        expect(screen.getByRole('heading', { name: 'Alarra Vane' })).toHaveProp('aria-level', 3);

        expect(
            screen.getByRole('button', { name: '19 AC, armor class set by you' }),
        ).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: '+2 Initiative, set by you' })).toBeOnTheScreen();
    });

    it('drops its bottom shadow when attached and restores it when standalone', async () => {
        const thorn = loadSheetFixture('thorn');
        const { rerender } = await render(<SheetPlate sheet={thorn} testID="plate" />);

        expect(screen.getByTestId('plate')).not.toHaveStyle({
            boxShadow: dropShadow(5, 'accent'),
        });

        await rerender(<SheetPlate sheet={thorn} attached={false} testID="plate" />);

        expect(screen.getByTestId('plate')).toHaveStyle({
            boxShadow: dropShadow(5, 'accent'),
        });
    });
});

describe('CompactSheetPlate', () => {
    it('renders Back, first name, concentration mark, compact HP with temp, and compact AC', async () => {
        const brenna = loadSheetFixture('brenna');
        const onConcentrationPress = jest.fn();
        const onVitalsPress = jest.fn();
        const onArmorPress = jest.fn();

        await render(
            <CompactSheetPlate
                sheet={brenna}
                onConcentrationPress={onConcentrationPress}
                onVitalsPress={onVitalsPress}
                onArmorPress={onArmorPress}
            />,
        );

        expect(screen.getByRole('link', { name: 'Back to characters' })).toBeOnTheScreen();

        const heading = screen.getByRole('heading', { name: 'Brenna' });

        expect(heading).toHaveProp('aria-level', 1);

        const conc = screen.getByRole('button', { name: 'Concentrating on Hex, open Hex' });

        expect(conc).toHaveStyle({ borderColor: colors.overprint });

        await fireEvent.press(conc);

        expect(onConcentrationPress).toHaveBeenCalledTimes(1);

        const hp = screen.getByRole('button', { name: /31\/44 \+5 temp/ });

        expect(hp).toHaveProp('aria-haspopup', 'dialog');

        expect(screen.getByText('+5 temp')).toHaveStyle({ color: colors.overprint });

        await fireEvent.press(hp);

        expect(onVitalsPress).toHaveBeenCalledTimes(1);

        const ac = screen.getByRole('button', { name: '13 AC, armor class' });

        expect(ac).toHaveStyle({ width: 36, height: 36 });

        await fireEvent.press(ac);

        expect(onArmorPress).toHaveBeenCalledTimes(1);
    });

    it('picks at most one status mark in priority order: bad, then conc, then ok', async () => {
        const brenna = loadSheetFixture('brenna');
        brenna.conditions = [{ key: 'poisoned', name: 'Poisoned', instances: 1 }];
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

    it('shows an en dash when hit points are unset and toggles bottom shadow with attached', async () => {
        const thorn = loadSheetFixture('thorn');
        thorn.hit_points = { current: null, maximum: null, temporary: 0 };

        const { rerender } = await render(
            <CompactSheetPlate sheet={thorn} headingLevel={3} testID="compact-plate" />,
        );

        expect(screen.getByRole('heading', { name: 'Thorn' })).toHaveProp('aria-level', 3);

        expect(screen.getByRole('button', { name: /Hit points not set/ })).toBeOnTheScreen();

        expect(screen.getByText('–')).toHaveStyle({ color: colors.dim });

        expect(screen.getByTestId('compact-plate')).not.toHaveStyle({
            boxShadow: dropShadow(5, 'accent'),
        });

        await rerender(<CompactSheetPlate sheet={thorn} attached={false} testID="compact-plate" />);

        expect(screen.getByTestId('compact-plate')).toHaveStyle({
            boxShadow: dropShadow(5, 'accent'),
        });
    });
});
