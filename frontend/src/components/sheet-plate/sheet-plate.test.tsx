import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { activeCondition } from '@/test-utils/active-condition';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { withSurfaces } from '@/test-utils/with-surfaces';
import { setFontScale } from '@/test-utils/window';
import { colors, dropShadow } from '@/theme';

import { SheetPlate } from './sheet-plate';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

describe('SheetPlate', () => {
    it('renders identity, vitals, spell save rail, and marks for a spellcaster', async () => {
        const brenna = loadSheetFixture('brenna');
        const handlers = {
            onMenuPress: jest.fn(),
            onArmorPress: jest.fn(),
            onInitiativePress: jest.fn(),
            onSpeedPress: jest.fn(),
            onFourthTilePress: jest.fn(),
            onConcentrationPress: jest.fn(),
        };

        const openSurface = jest.fn();
        await render(withSurfaces(<SheetPlate sheet={brenna} {...handlers} />, openSurface));

        const back = screen.getByRole('link', { name: 'Back to characters' });

        expect(back).toBeOnTheScreen();

        expect(back).toHaveProp('href', '/');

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

        expect(openSurface).toHaveBeenLastCalledWith('hit-points', undefined);

        await fireEvent.press(screen.getByRole('button', { name: '13 AC, armor class' }));

        expect(handlers.onArmorPress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: '+2 Initiative' }));

        expect(handlers.onInitiativePress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: '30 Speed' }));

        expect(handlers.onSpeedPress).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByRole('button', { name: '15 Spell save' }));

        expect(handlers.onFourthTilePress).toHaveBeenCalledTimes(1);

        const concentration = screen.getByRole('button', {
            name: 'Concentrating: Hex, open Hex',
        });

        expect(concentration).toHaveStyle({ borderColor: colors.overprint });

        expect(screen.getByText('Concentrating: Hex')).toHaveStyle({ color: colors.overprint });

        await fireEvent.press(concentration);

        expect(handlers.onConcentrationPress).toHaveBeenCalledTimes(1);

        const inspired = screen.getByRole('button', { name: 'Inspired, open status' });

        expect(inspired).toHaveStyle({ borderColor: colors.structural });

        expect(screen.getByText('Inspired')).toHaveStyle({ color: colors.structural });

        await fireEvent.press(inspired);

        expect(openSurface).toHaveBeenLastCalledWith('status', 'inspiration');

        await fireEvent.press(
            screen.getByRole('button', {
                name: 'Condition. Open status: inspiration, conditions and exhaustion',
            }),
        );

        expect(openSurface).toHaveBeenLastCalledWith('status', undefined);

        const rest = screen.getByRole('button', { name: 'Rest' });

        expect(rest).toHaveStyle({ marginLeft: 'auto', backgroundColor: colors.accent });

        await fireEvent.press(rest);

        expect(openSurface).toHaveBeenLastCalledWith('rest', undefined);

        expect(openSurface).toHaveBeenCalledTimes(4);
    });

    it('shows Proficiency instead of Spell save when the character has no spellcasting', async () => {
        const thorn = loadSheetFixture('thorn');
        await render(<SheetPlate sheet={thorn} />);

        expect(screen.getByRole('button', { name: '+3 Proficiency' })).toBeOnTheScreen();

        expect(screen.queryByText('Spell save')).not.toBeOnTheScreen();
    });

    it('shows unset Initiative and Speed beside a saved Proficiency on a sparse sheet', async () => {
        const unset = { value: null, calculated: null, override: null };
        const sparse = {
            ...loadSheetFixture('thorn'),
            proficiency_bonus: 2,
            initiative: unset,
            speed: unset,
        };
        await render(<SheetPlate sheet={sparse} />);

        const initiative = screen.getByRole('button', { name: 'Initiative not set' });
        const speed = screen.getByRole('button', { name: 'Speed not set' });

        expect(within(initiative).getByText('\u2013')).toBeOnTheScreen();

        expect(within(speed).getByText('\u2013')).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: '+2 Proficiency' })).toBeOnTheScreen();
    });

    it('shows active conditions and exhaustion as bad marks before concentration and inspiration', async () => {
        const brenna = loadSheetFixture('brenna');
        brenna.conditions = [
            activeCondition('poisoned', 'Poisoned'),
            activeCondition('custom-x', 'X'),
        ];
        brenna.exhaustion_level = 2;

        await render(<SheetPlate sheet={brenna} />);

        const poisoned = screen.getByRole('button', { name: 'Poisoned, open status' });
        const shortCondition = screen.getByRole('button', { name: 'X, open status' });
        const exhaustion = screen.getByRole('button', { name: 'Exhaustion 2, open status' });

        expect(poisoned).toHaveStyle({ borderColor: colors.accent });

        expect(shortCondition).toHaveStyle({ borderColor: colors.accent, minWidth: 44 });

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

    it('renders keyboard focus rings on Back, Sheet menu, and Rest with no handlers', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const thorn = loadSheetFixture('thorn');
        await render(<SheetPlate sheet={thorn} />);

        for (const control of [
            screen.getByRole('link', { name: 'Back to characters' }),
            screen.getByRole('button', { name: 'Sheet menu' }),
            screen.getByRole('button', { name: 'Rest' }),
        ]) {
            await fireEvent(control, 'focus', { currentTarget: { matches: () => true } });

            expect(control).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });

            await fireEvent(control, 'blur');

            expect(control).not.toHaveStyle({ outlineWidth: 2 });
        }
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
