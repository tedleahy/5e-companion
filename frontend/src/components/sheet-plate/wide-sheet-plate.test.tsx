import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import type { Element } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { WideSheetPlate } from './wide-sheet-plate';

const BRENNA = loadSheetFixture('brenna');

beforeEach(() => setWindow({ width: 1440, fontScale: 1 }));

afterEach(() => {
    jest.restoreAllMocks();
});

/** One landmark from each part of the plate that has text. */
const LANDMARKS = ['Brenna Duskhollow', 'Condition', ' hit points', 'AC', 'Rest'];

/** The plate's landmarks in reading order, with `row 2` where that starts. */
function readingOrder() {
    const walk = (element: Element): string[] => {
        if (element.props.testID === 'plate-row-break') return ['row 2'];
        return element.children.flatMap((child) =>
            typeof child === 'string' ? child : walk(child),
        );
    };
    return walk(screen.getByTestId('plate'))
        .map((text) => LANDMARKS.find((landmark) => text.endsWith(landmark)) ?? text)
        .filter((text) => text === 'row 2' || LANDMARKS.includes(text));
}

describe('WideSheetPlate', () => {
    const DESKTOP = ['Brenna Duskhollow', 'Condition', ' hit points', 'AC', 'Rest'];
    const LANDSCAPE = ['Brenna Duskhollow', 'Condition', 'AC', 'Rest', 'row 2', ' hit points'];
    const PORTRAIT = ['Brenna Duskhollow', 'Condition', 'Rest', 'row 2', ' hit points', 'AC'];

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
        const focusRing = { outlineColor: colors.onStructural, outlineWidth: 2 };
        await fireEvent(screen.getByRole('button', { name: '13 AC, armor class' }), 'focus', {
            currentTarget: { matches: () => true },
        });

        for (const width of [1100, 800, 1440]) {
            await setWindow({ width });

            expect(screen.getByRole('button', { name: '13 AC, armor class' })).toHaveStyle(
                focusRing,
            );
        }
    });
});
