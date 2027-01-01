import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import ComponentLibraryRoute from '@/app/component-library';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { headings } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { ComponentLibrary } from './component-library';

// After the screen, because it replaces Reanimated with a mock that has no useReducedMotion.
import { renderRouter } from 'expo-router/testing-library';

// Phones don't get the wide plates, whose names would repeat the phone plates'.
beforeEach(() => setWindow({ width: 390, fontScale: 1 }));

describe('ComponentLibrary', () => {
    it('has a section for each component', async () => {
        await render(<ComponentLibrary />);

        const sections = screen
            .getAllByRole('heading')
            .filter((heading) => heading.props['aria-level'] === 2);

        expect(sections.map((heading) => heading.props.children)).toEqual([
            'Paper',
            'Heading',
            'VisuallyHidden',
            'SearchIcon',
            'ClearIcon',
            'WarningIcon',
            'CharacterToken',
            'HitPoints',
            'LevelBlock',
            'Spinner',
            'PrintPressable',
            'PrimaryButton',
            'SecondaryButton',
            'DangerButton',
            'OverrideBadge',
            'ArmorRing',
            'VitalsCutout',
            'RailTile',
            'Mark',
            'SheetTabs',
            'SheetStrip',
            'SheetPlate',
            'CompactSheetPlate',
            'WideSheetPlate',
            'Block',
            'PipRow',
            'ResourceRow',
            'AttackTable',
            'ActionRow',
            'RankShape',
            'SkillRows',
            'CoinTiles',
            'PadSwitch',
            'AmountPad',
            'StepButton',
            'NumberTiles',
            'ItemRow',
            'LabeledValues',
            'WarningStrip',
            'BottomSheet',
            'SidePanel',
            'SheetSurface',
        ]);
    });

    it('renders the existing and F2 sheet header components in their states', async () => {
        await render(<ComponentLibrary />);

        expect(screen.getByText('68/72 hit points')).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: 'Sort: name' })).toBeOnTheScreen();

        expect(screen.getByRole('heading', { name: 'Brenna Duskhollow' })).toHaveProp(
            'aria-level',
            3,
        );

        expect(screen.getByRole('heading', { name: 'Thorn Grimsby' })).toBeOnTheScreen();

        expect(screen.getByRole('heading', { name: 'Alarra Vane' })).toBeOnTheScreen();

        expect(screen.getByRole('heading', { name: 'Vesper Quill' })).toBeOnTheScreen();

        expect(screen.getByText('Poisoned +1')).toBeOnTheScreen();

        // Frame 62 saved-data sparse plate (Kethra) and level-0 fully unset plate (Nyra).
        expect(screen.getByRole('heading', { name: 'Kethra Ironsong' })).toBeOnTheScreen();

        expect(screen.getByText('Hill dwarf paladin 3, Oath of devotion')).toBeOnTheScreen();

        expect(
            screen.getByRole('button', { name: '28/28 hit points. Tap to heal or damage.' }),
        ).toBeOnTheScreen();

        expect(
            screen.getAllByRole('button', { name: '18 AC, armor class set by you' }).length,
        ).toBeGreaterThanOrEqual(2);

        expect(screen.getByRole('heading', { name: 'Nyra Ashfall' })).toBeOnTheScreen();

        expect(screen.getByRole('heading', { name: 'Nyra' })).toBeOnTheScreen();

        expect(
            screen.getAllByRole('button', { name: 'Hit points not set' }).length,
        ).toBeGreaterThanOrEqual(2);

        expect(
            screen.getAllByRole('button', { name: 'AC not set, armor class' }).length,
        ).toBeGreaterThanOrEqual(4);

        // Interactive ConditionButton in the Mark section and on every tall plate.
        const conditionButtons = screen.getAllByRole('button', {
            name: 'Condition. Open status: inspiration, conditions and exhaustion',
        });

        expect(conditionButtons.length).toBeGreaterThanOrEqual(7);

        expect(conditionButtons[0]).toHaveProp('aria-haspopup', 'dialog');

        // Both 5-tab and 4-tab interactive SheetTabs demos update selection when pressed.
        const tabBars = screen.getAllByLabelText('Sheet sections');

        expect(tabBars.length).toBeGreaterThanOrEqual(2);

        const fiveTabSpells = within(tabBars[0]).getByRole('tab', { name: 'Spells' });
        await fireEvent.press(fiveTabSpells);

        expect(fiveTabSpells).toHaveProp('accessibilityState', { selected: true });

        expect(within(tabBars[1]).queryByRole('tab', { name: 'Spells' })).toBeNull();

        const fourTabGear = within(tabBars[1]).getByRole('tab', { name: 'Gear' });
        await fireEvent.press(fourTabGear);

        expect(fourTabGear).toHaveProp('accessibilityState', { selected: true });
    });

    it.each([
        [390, []],
        [820, ['spells', 'stats', 'stats']],
        [1440, ['spells', 'gear', 'spells']],
    ])(
        'shows the strips for a %s-wide window, each with its own tab selected',
        async (width, selected) => {
            const { width: usualWidth } = Dimensions.get('window');
            await setWindow({ width });
            await render(<ComponentLibrary section="SheetStrip" />);

            // Across the whole window, as on the sheet. A phone has a note in the card instead.
            expect(screen.queryAllByTestId('full-width-demo')).toHaveLength(width < 720 ? 0 : 1);

            expect(screen.queryAllByText(/^Phones don't use this strip\./)).toHaveLength(
                width < 720 ? 1 : 0,
            );

            const strips = screen.queryAllByTestId('sheet-strip');

            expect(
                strips.map((strip) =>
                    within(strip)
                        .getByRole('tab', { selected: true })
                        .props.testID.replace('sheet-tab-', ''),
                ),
            ).toEqual(selected);

            await setWindow({ width: usualWidth });
        },
    );

    it('renders the F3 blocks and rows in their states', async () => {
        await render(<ComponentLibrary />);

        const brenna = loadSheetFixture('brenna');

        for (const { name } of brenna.resources) {
            expect(screen.getAllByRole('adjustable', { name }).length).toBeGreaterThan(0);
        }

        // Contained items too, since every container is open.
        for (const { name } of [...brenna.attacks, ...brenna.actions, ...brenna.items]) {
            expect(screen.getAllByText(name, { exact: false }).length).toBeGreaterThan(0);
        }

        // Frame 62's pool is too big for pips.
        expect(screen.getByRole('button', { name: 'Spend 1 from Lay on hands' })).toBeOnTheScreen();

        expect(screen.getByLabelText('2 left, maximum unknown')).toBeOnTheScreen();

        expect(screen.getByLabelText('Unlimited')).toBeOnTheScreen();

        expect(
            screen.getByRole('button', { name: 'Medicine +9, proficient, set by you' }),
        ).toBeOnTheScreen();

        expect(
            screen.getByRole('button', { name: 'Stealth +3, half proficient' }),
        ).toBeOnTheScreen();

        expect(
            screen.getByRole('button', { name: 'Investigation +9, expertise' }),
        ).toBeOnTheScreen();

        expect(
            screen.getByRole('button', { name: 'Strength not set, not proficient' }),
        ).toBeOnTheScreen();

        expect(screen.getByRole('button', { name: 'Charisma +7, proficient' })).toBeOnTheScreen();

        expect(screen.getByText('Electrum')).toBeOnTheScreen();

        // A bonus action, two rolls on one attack, and a bonus and DC nobody can work out.
        expect(screen.getByText('Bonus action, 60 ft', { exact: false })).toBeOnTheScreen();

        // Both rolls sit in the Warhammer's own damage cell, not just somewhere on the page.
        const coldRows = screen
            .getAllByRole('row')
            .filter((row) => within(row).queryByText('cold'));

        expect(coldRows).toHaveLength(1);

        expect(within(coldRows[0]).getByText('Warhammer')).toBeOnTheScreen();

        const [, , damage] = coldRows[0].children as (typeof coldRows)[number][];

        expect(damage).toHaveProp('role', 'cell');

        expect(damage).toHaveTextContent('1d8+6bludgeoning1d6cold');

        expect(screen.getByLabelText('Hit not set')).toBeOnTheScreen();

        expect(screen.getByLabelText('Wis save not set')).toBeOnTheScreen();

        // Resources with no summary say when they come back.
        for (const rest of ['Short rest', 'Long rest', 'Dawn', 'By hand']) {
            expect(screen.getByText(rest)).toBeOnTheScreen();
        }

        // Casting cards, passive scores, a detail card's numbers, and numbers nobody can work out.
        for (const name of [
            'Ability Cha',
            'Save DC 15',
            'Attack +7',
            'Ability Wis',
            'Save DC 12',
            'Perception 14',
            'Insight 17',
            'To hit +5',
            'Piercing 1d4+2',
            'Thrown, ft 20/60',
            'Ability not set',
            'Save DC not set',
            'Attack not set',
        ]) {
            expect(screen.getByLabelText(name)).toBeOnTheScreen();
        }

        const nests = screen.getAllByTestId('nest');

        expect(nests.some((nest) => within(nest).queryByTestId('nest'))).toBe(true);

        expect(screen.getByText('Strapped across the outside of my left boot')).toBeOnTheScreen();

        expect(screen.getByText(brenna.profile.age as string)).toBeOnTheScreen();

        expect(screen.getByText(brenna.profile.appearance as string)).toBeOnTheScreen();

        // A counter that didn't save, then frame 6's two actionable warnings.
        const strips = screen.getAllByTestId('warning-strip');

        expect(strips).toHaveLength(3);

        expect(
            strips.map((strip) =>
                within(strip)
                    .queryAllByRole('button')
                    .map((button) => within(button).getByText(/./).props.children),
            ),
        ).toEqual([['Try again'], ['Fix'], ['Open']]);

        expect(strips[0]).toHaveTextContent(/^That use wasn't saved as spent/);

        expect(strips[1]).toHaveTextContent(/^Three slots marked spent/);

        expect(strips[2]).toHaveTextContent(/^Hunger of Hadar/);
    });

    it('shows one section alone when the route names it', async () => {
        await renderRouter(
            { 'component-library': ComponentLibraryRoute },
            { initialUrl: '/component-library?section=Spinner' },
        );

        expect(headings()).toEqual([
            ['Component library', 1],
            ['Spinner', 2],
        ]);
    });

    it('shows a comma-separated subset of sections when the route lists several', async () => {
        await renderRouter(
            { 'component-library': ComponentLibraryRoute },
            { initialUrl: '/component-library?section=Spinner,Paper' },
        );

        expect(headings()).toEqual([
            ['Component library', 1],
            ['Paper', 2],
            ['Spinner', 2],
        ]);
    });

    it('covers every component library section in the accessibility pages', async () => {
        await render(<ComponentLibrary />);
        const sections = screen
            .getAllByRole('heading')
            .filter((heading) => heading.props['aria-level'] === 2)
            .map((heading) => heading.props.children as string);

        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PAGES } = require('../../scripts/a11y/pages') as {
            PAGES: { route: string }[];
        };
        const libraryRoutes = PAGES.map(({ route }) => route).filter((route) =>
            route.startsWith('/component-library'),
        );
        const covered = new Set<string>();
        for (const route of libraryRoutes) {
            const section = new URL(route, 'http://127.0.0.1').searchParams.get('section');
            if (!section) {
                for (const name of sections) covered.add(name);
            } else {
                // `SidePanel:footer` opens one of a section's examples.
                for (const name of section.split(',')) covered.add(name.split(':')[0]);
            }
        }

        expect([...covered].sort()).toEqual([...sections].sort());
    });

    it('sends a release build to the character list, even with a section named', async () => {
        const globals = globalThis as unknown as { __DEV__: boolean };
        const originalDev = globals.__DEV__;

        globals.__DEV__ = false;
        try {
            await renderRouter(
                { index: () => null, 'component-library': ComponentLibraryRoute },
                { initialUrl: '/component-library?section=Spinner' },
            );
        } finally {
            globals.__DEV__ = originalDev;
        }

        expect(screen).toHavePathname('/');

        expect(screen.queryByRole('heading')).toBeNull();
    });

    it('shows the wide plates across the whole page, and a note in the card on a phone', async () => {
        await setWindow({ width: 1440 });
        await render(<ComponentLibrary section="WideSheetPlate" />);

        // The tall plate, then the compact row, in a window of any height.
        expect(screen.getAllByRole('heading', { name: 'Vesper Quill' })).toHaveLength(2);

        expect(screen.getAllByText('Poisoned +1')).toHaveLength(1);

        // Cancels the page's padding. Setting the window's width would run under a scrollbar.
        expect(screen.getByTestId('full-width-demo')).toHaveStyle({ marginHorizontal: -24 });

        expect(screen.getByTestId('full-width-demo')).not.toHaveStyle({
            width: expect.anything(),
        });

        await setWindow({ width: 390 });

        expect(screen.queryByTestId('full-width-demo')).toBeNull();

        expect(screen.queryByRole('heading', { name: 'Vesper Quill' })).toBeNull();

        expect(screen.getByText(/^Phones don't use this plate\./)).toBeOnTheScreen();
    });

    it('does not load sheet fixtures when __DEV__ is false', () => {
        const globals = globalThis as unknown as { __DEV__: boolean };
        const originalDev = globals.__DEV__;
        const loadSheetFixture = jest.fn();

        globals.__DEV__ = false;
        try {
            jest.isolateModules(() => {
                jest.doMock('@/test-utils/sheet-fixtures', () => ({ loadSheetFixture }));
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                require('./component-library');
            });
        } finally {
            globals.__DEV__ = originalDev;
            jest.unmock('@/test-utils/sheet-fixtures');
        }

        expect(loadSheetFixture).not.toHaveBeenCalled();
    });

    it('renders BottomSheet and SidePanel demos with short, overflowing, footer and short-window examples', async () => {
        await setWindow({ width: 390, height: 812 });
        await render(<ComponentLibrary section="BottomSheet" />);

        await fireEvent.press(screen.getByRole('button', { name: 'Open short sheet' }));
        const shortSheet = screen.getByLabelText('Hit points');

        expect(shortSheet).toHaveProp('role', 'dialog');

        expect(shortSheet).toHaveProp('aria-modal', true);

        expect(within(shortSheet).getByText('Brenna is at 0 hit points.')).toBeOnTheScreen();

        await fireEvent.press(within(shortSheet).getByRole('button', { name: 'Close' }));

        expect(screen.queryByLabelText('Hit points')).toBeNull();

        await fireEvent.press(screen.getByRole('button', { name: 'Open overflowing sheet' }));
        const overflowSheet = screen.getByLabelText('Status');

        expect(within(overflowSheet).getByText('Unconscious')).toBeOnTheScreen();

        await fireEvent.press(within(overflowSheet).getByRole('button', { name: 'Close' }));

        await fireEvent.press(screen.getByRole('button', { name: 'Open sheet with footer' }));
        const footerSheet = screen.getByLabelText('Rest');

        expect(
            within(footerSheet).getByRole('button', { name: 'Take a short rest' }),
        ).toBeOnTheScreen();

        await fireEvent.press(within(footerSheet).getByRole('button', { name: 'Close' }));

        await setWindow({ width: 1440, height: 900 });
        await screen.rerender(<ComponentLibrary section="SidePanel" />);

        expect(screen.getByTestId('full-width-demo')).toBeOnTheScreen();

        expect(screen.queryByLabelText('Hit points')).toBeNull();

        await fireEvent.press(screen.getByRole('button', { name: 'Open short panel' }));
        const shortPanel = screen.getByLabelText('Hit points');

        expect(shortPanel).toHaveProp('role', 'dialog');

        expect(shortPanel.props['aria-modal']).toBeUndefined();

        // Opening another demo replaces the panel in place.
        await fireEvent.press(screen.getByRole('button', { name: 'Open panel with footer' }));
        const footerPanel = screen.getByLabelText('Rest');

        expect(
            within(footerPanel).getByRole('button', { name: 'Take a short rest' }),
        ).toBeOnTheScreen();

        await fireEvent.press(within(footerPanel).getByRole('button', { name: 'Close rest' }));

        expect(screen.queryByLabelText('Rest')).toBeNull();

        await fireEvent.press(screen.getByRole('button', { name: 'Open overflowing panel' }));

        expect(within(screen.getByLabelText('Status')).getByText('Unconscious')).toBeOnTheScreen();

        // Short window shrinks the interactive stage so the footer fits inside 390 tall while the
        // neighboring Play column scrolls independently instead of clipping Neighbor taps.
        await setWindow({ width: 844, height: 390 });

        expect(screen.getByTestId('side-panel-interactive')).toHaveStyle({ height: 294 });

        expect(screen.getByTestId('side-panel-live-column')).toHaveProp(
            'nestedScrollEnabled',
            true,
        );

        await setWindow({ width: 390, height: 812 });

        expect(screen.getByText(/^Phones don't use this panel\./)).toBeOnTheScreen();
    });
});
