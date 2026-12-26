import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import type { Element } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';
import { colors, typography } from '@/theme';

import { WideSheetPlate } from './wide-sheet-plate';

const BRENNA = loadSheetFixture('brenna');
const THORN = loadSheetFixture('thorn');

beforeEach(() => setWindow({ width: 1440, height: 900, fontScale: 1 }));

afterEach(() => {
    jest.restoreAllMocks();
});

/** What each part of the plate starts with, or its label where it's only an icon. */
const LANDMARKS: Record<string, string> = {
    'Back to characters': 'back',
    B: 'token',
    'Brenna Duskhollow': 'name',
    'Half-elf warlock 6, the Fiend': 'class line',
    Condition: 'marks',
    Hex: 'one mark',
    ' hit points': 'vitals',
    '31/44 +5 temp hit points. Open the hit point pad': 'vitals',
    AC: 'rail',
    Rest: 'rest',
    'Sheet menu': 'menu',
    'row 2': 'row 2',
};

/** The plate's parts in reading order, with `row 2` where that starts. */
function readingOrder() {
    const walk = (element: Element): string[] => {
        if (element.props.testID === 'plate-row-break') return ['row 2'];
        return [
            element.props['aria-label'] ?? element.props.accessibilityLabel,
            ...element.children.flatMap((child) =>
                typeof child === 'string' ? child : walk(child),
            ),
        ];
    };
    return walk(screen.getByTestId('plate')).flatMap((text) => LANDMARKS[text] ?? []);
}

/** Focuses a control as the keyboard would, which draws its focus ring. */
async function focus(control: Element) {
    await fireEvent(control, 'focus', { currentTarget: { matches: () => true } });
}

const FOCUS_RING = { outlineColor: colors.onStructural, outlineWidth: 2 };

describe('WideSheetPlate', () => {
    const START = ['back', 'token', 'name', 'class line', 'marks'];
    const DESKTOP = [...START, 'vitals', 'rail', 'rest', 'menu'];
    const LANDSCAPE = [...START, 'rail', 'rest', 'menu', 'row 2', 'vitals'];
    const PORTRAIT = [...START, 'rest', 'menu', 'row 2', 'vitals', 'rail'];

    it.each([
        ['one row on desktop', 1280, 1, DESKTOP],
        ['the vitals on row two in landscape', 1279, 1, LANDSCAPE],
        ['the vitals on row two in landscape', 1024, 1, LANDSCAPE],
        ['the vitals and rail on row two in portrait', 1023, 1, PORTRAIT],
        ['the vitals and rail on row two in portrait', 720, 1, PORTRAIT],
        ['the next narrower layout for enlarged text', 1280, 1.15, LANDSCAPE],
        ['the next narrower layout for enlarged text', 1024, 1.15, PORTRAIT],
    ])('has %s, at %i points and a text size of %f', async (_layout, width, fontScale, order) => {
        await setWindow({ width, fontScale });
        await render(<WideSheetPlate sheet={BRENNA} testID="plate" />);

        expect(readingOrder()).toEqual(order);
    });

    it('gives a name more room below 1440 points', async () => {
        await setWindow({ width: 1439 });
        await render(<WideSheetPlate sheet={BRENNA} />);
        const vitals = screen.getByRole('button', { name: /hit points/ });

        expect(vitals).toHaveStyle({ width: 370 });

        await setWindow({ width: 1440 });

        expect(vitals).toHaveStyle({ width: 420 });
    });

    // On Android, `flex` or `flexBasis` here would keep the last layout's width, and push the rail onto
    // a third row. Jest has no layout, so this checks the styles that avoid it.
    it.each([1440, 1279, 1023])('sizes the vitals by width alone at %i points', async (width) => {
        await setWindow({ width });
        await render(<WideSheetPlate sheet={BRENNA} />);
        const vitals = screen.getByRole('button', { name: /hit points/ });

        expect(vitals).toHaveStyle(
            width === 1440 ? { width: 420, flexGrow: 0 } : { width: 0, flexGrow: 1 },
        );

        for (const basis of ['flex', 'flexBasis']) {
            expect(vitals).not.toHaveStyle({ [basis]: expect.anything() });
        }
    });

    it('keeps the name on one line, and stops it growing at 1.4', async () => {
        await setWindow({ width: 720, fontScale: 2 });
        await render(<WideSheetPlate sheet={BRENNA} />);
        const name = screen.getByRole('heading', { name: 'Brenna Duskhollow' });

        expect(name).toHaveProp('numberOfLines', 1);

        expect(name).toHaveStyle({ fontSize: 42, lineHeight: 33 * 1.4 });
    });

    it("keeps a mark inside its column, however long the condition's name", async () => {
        const name = 'Cursed by the hag of Ashgrove until the next new moon';
        const sheet: CharacterSheet = {
            ...BRENNA,
            conditions: [{ key: 'custom', name, instances: 1 }],
        };
        await render(<WideSheetPlate sheet={sheet} />);

        expect(screen.getByRole('button', { name: `${name}, open status` })).toHaveStyle({
            maxWidth: '100%',
        });
    });

    it('runs the handler for each control', async () => {
        const pressed: string[] = [];
        const press = (part: string) => () => pressed.push(part);
        await render(
            <WideSheetPlate
                sheet={BRENNA}
                onMenuPress={press('menu')}
                onVitalsPress={press('vitals')}
                onArmorPress={press('armor')}
                onInitiativePress={press('initiative')}
                onSpeedPress={press('speed')}
                onFourthTilePress={press('fourth tile')}
                onConcentrationPress={press('concentration')}
                onStatusPress={press('status')}
                onRestPress={press('rest')}
            />,
        );

        for (const button of screen.getAllByRole('button')) await fireEvent.press(button);

        expect(pressed).toEqual([
            'concentration',
            'status',
            'status',
            'vitals',
            'armor',
            'initiative',
            'speed',
            'fourth tile',
            'rest',
            'menu',
        ]);
    });

    it('keeps keyboard focus on a control as the layout changes, on the web', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<WideSheetPlate sheet={BRENNA} />);
        await focus(screen.getByRole('button', { name: '13 AC, armor class' }));

        for (const width of [1100, 800, 1440]) {
            await setWindow({ width });

            expect(screen.getByRole('button', { name: '13 AC, armor class' })).toHaveStyle(
                FOCUS_RING,
            );
        }
    });
});

describe('WideSheetPlate in a short window', () => {
    const SHORT = ['back', 'name', 'one mark', 'vitals', 'rail', 'rest', 'menu'];

    it.each([720, 844, 1024, 1440])(
        'is one row under 480 points tall, at %i wide',
        async (width) => {
            await setWindow({ width, height: 479 });
            await render(<WideSheetPlate sheet={BRENNA} testID="plate" />);

            expect(readingOrder()).toEqual(SHORT);

            await setWindow({ height: 480 });

            expect(readingOrder()).toContain('token');
        },
    );

    it('takes `compact` over the height of the window', async () => {
        const { rerender } = await render(<WideSheetPlate sheet={BRENNA} testID="plate" compact />);

        expect(readingOrder()).toEqual(SHORT);

        await setWindow({ height: 390 });
        await rerender(<WideSheetPlate sheet={BRENNA} testID="plate" compact={false} />);

        expect(readingOrder()).toContain('token');
    });

    it('gives the full name the spare width, on one line', async () => {
        await setWindow({ width: 844, height: 390, fontScale: 2 });
        await render(<WideSheetPlate sheet={BRENNA} />);
        const name = screen.getByRole('heading', { name: 'Brenna Duskhollow' });

        expect(name).toHaveProp('numberOfLines', 1);

        expect(name).toHaveStyle({ fontSize: typography.namePhone.fontSize * 1.4 });

        expect(name.parent).toHaveStyle({ flex: 1, minWidth: 0 });
    });

    it('shows the most urgent mark alone', async () => {
        await setWindow({ height: 390 });
        const onStatusPress = jest.fn();
        const sheet: CharacterSheet = {
            ...BRENNA,
            conditions: [{ key: 'poisoned', name: 'Poisoned', instances: 1 }],
            exhaustion_level: 2,
        };
        await render(<WideSheetPlate sheet={sheet} onStatusPress={onStatusPress} />);

        expect(screen.queryByText('Hex')).toBeNull();

        expect(screen.queryByText('Condition')).toBeNull();

        await fireEvent.press(screen.getByRole('button', { name: /^Poisoned \+1\./ }));

        expect(onStatusPress).toHaveBeenCalledTimes(1);
    });

    it('has the Condition button where there is no mark to show', async () => {
        await setWindow({ height: 390 });
        const onStatusPress = jest.fn();
        await render(<WideSheetPlate sheet={THORN} onStatusPress={onStatusPress} />);

        const condition = screen.getByRole('button', { name: /^Condition\./ });

        // At the top of the row, the window's edge would cut into its touch area.
        expect(condition).toHaveStyle({ alignSelf: 'center' });

        await fireEvent.press(condition);

        expect(onStatusPress).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['mark', BRENNA, /^Concentrating on Hex/],
        ['Condition button', THORN, /^Condition\./],
    ])('leaves the %s out above a text size of 1.3', async (_part, sheet, name) => {
        await setWindow({ height: 390, fontScale: 1.3 });
        await render(<WideSheetPlate sheet={sheet} />);

        expect(screen.getByRole('button', { name })).toBeOnTheScreen();

        await setWindow({ fontScale: 1.31 });

        expect(screen.queryByRole('button', { name })).toBeNull();
    });

    it('runs the handler for each control', async () => {
        await setWindow({ height: 390 });
        const pressed: string[] = [];
        const press = (part: string) => () => pressed.push(part);
        await render(
            <WideSheetPlate
                sheet={BRENNA}
                onMenuPress={press('menu')}
                onVitalsPress={press('vitals')}
                onArmorPress={press('armor')}
                onInitiativePress={press('initiative')}
                onSpeedPress={press('speed')}
                onFourthTilePress={press('fourth tile')}
                onConcentrationPress={press('concentration')}
                onRestPress={press('rest')}
            />,
        );

        for (const button of screen.getAllByRole('button')) await fireEvent.press(button);

        expect(pressed).toEqual([
            'concentration',
            'vitals',
            'armor',
            'initiative',
            'speed',
            'fourth tile',
            'rest',
            'menu',
        ]);
    });

    it.each([
        ['link', 'Back to characters'],
        ['button', /hit points/],
        ['button', '13 AC, armor class'],
        ['button', '+2 Initiative'],
        ['button', '30 Speed'],
        ['button', '15 Spell save'],
        ['button', 'Rest'],
        ['button', 'Sheet menu'],
    ])('keeps keyboard focus on the %s %s as the height crosses 480', async (role, name) => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<WideSheetPlate sheet={BRENNA} />);
        await focus(screen.getByRole(role, { name }));

        for (const height of [390, 900]) {
            await setWindow({ height });

            expect(screen.getByRole(role, { name })).toHaveStyle(FOCUS_RING);
        }
    });

    // Android keeps an old `flexBasis` after a resize. Jest has no layout, so this checks that the
    // hit points hand back the width and share of the row they had on the taller plate.
    it('sizes hit points by their text after the tall plate', async () => {
        await setWindow({ width: 844 });
        await render(<WideSheetPlate sheet={BRENNA} />);
        await setWindow({ height: 390 });
        const vitals = screen.getByRole('button', { name: /hit points/ });

        for (const size of ['width', 'flex', 'flexBasis', 'flexGrow']) {
            expect(vitals).not.toHaveStyle({ [size]: expect.anything() });
        }
    });
});
