import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors, dropShadow } from '@/theme';

import { CompactSheetPlate, SheetPlate } from './sheet-plate';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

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

        expect(handlers.onVitalsPress).toHaveBeenCalledTimes(1);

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
            { key: 'poisoned', name: 'Poisoned', instances: 1 },
            { key: 'custom-x', name: 'X', instances: 1 },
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

        expect(onVitalsPress).toHaveBeenCalledTimes(1);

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

        brenna.conditions = [{ key: 'x', name: 'X', instances: 1 }];
        await rerender(<CompactSheetPlate sheet={{ ...brenna }} />);

        expect(screen.getByRole('button', { name: 'X, open status' })).toHaveStyle({
            minWidth: 44,
        });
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
