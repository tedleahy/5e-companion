import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, View } from 'react-native';

import { setFontScale, setWindow } from '@/test-utils/window';
import { colors, dropShadow, fonts } from '@/theme';

import { SheetTabs, type SheetTab } from './sheet-tabs';

beforeEach(() => setWindow({ width: 390, fontScale: 1 }));

afterEach(() => {
    jest.restoreAllMocks();
});

describe('SheetTabs', () => {
    it('keeps tabs equal at the default text size', async () => {
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

        for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ flexBasis: 0 });

        expect(screen.getByText('Character')).toHaveStyle({ fontSize: 11.5, lineHeight: 13.2 });
    });

    it('sizes tabs to their words on windows narrower than 390, where "Character" would split', async () => {
        await setWindow({ width: 360 });
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

        for (const tab of screen.getAllByRole('tab'))
            expect(tab).toHaveStyle({ flexBasis: 'auto' });

        await setWindow({ width: 390 });

        for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ flexBasis: 0 });
    });

    it('sizes tabs to their words at larger text sizes, and stops labels growing at 1.4', async () => {
        await setFontScale(1.15);
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

        for (const tab of screen.getAllByRole('tab'))
            expect(tab).toHaveStyle({ flexBasis: 'auto' });

        await setFontScale(2);

        const label = screen.getByText('Character');

        expect(label).toHaveProp('allowFontScaling', false);

        expect(label).toHaveStyle({ fontSize: 11.5 * 1.4, lineHeight: 13.2 * 1.4 });
    });

    it('renders all five tabs with 16-point outline icons, selected styling, and web roving tabIndex', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const onSelect = jest.fn();
        await render(<SheetTabs activeTab="play" onSelect={onSelect} />);
        const tablist = screen.getByLabelText('Sheet sections');
        const tabs = screen.getAllByRole('tab');

        expect(tablist).toHaveProp('role', 'tablist');

        expect(tablist).toHaveStyle({
            backgroundColor: colors.structural,
            boxShadow: dropShadow(5, 'accent'),
        });

        expect(tabs).toHaveLength(5);

        for (const tabKey of ['play', 'stats', 'spells', 'gear', 'character'] as const) {
            const icon = screen.getByTestId(`tab-icon-${tabKey}`, { includeHiddenElements: true });

            expect(icon).toHaveProp('width', 16);

            expect(icon).toHaveProp('height', 16);

            expect(icon).toHaveProp('strokeWidth', 1.8);
        }

        expect(tabs[0]).toHaveProp('accessibilityState', { selected: true });

        expect(tabs[0]).toHaveProp('tabIndex', 0);

        expect(tabs[0]).toHaveStyle({ backgroundColor: colors.card });

        expect(screen.getByText('Play')).toHaveStyle({
            color: colors.structural,
            fontFamily: fonts.bold,
        });

        expect(screen.getByText('Character').props.numberOfLines).toBeUndefined();

        expect(tabs[1]).toHaveProp('accessibilityState', { selected: false });

        expect(tabs[1]).toHaveProp('tabIndex', -1);

        expect(tabs[1]).toHaveStyle({ backgroundColor: colors.chipOnPlate });

        await fireEvent.press(tabs[2]);

        expect(onSelect).toHaveBeenCalledWith('spells');

        await fireEvent(tabs[0], 'focus', { currentTarget: { matches: () => true } });

        expect(tabs[0]).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });
    });

    it.each(['android', 'ios'] as const)(
        'omits tabIndex on %s so unselected tabs stay activatable',
        async (os) => {
            jest.replaceProperty(Platform, 'OS', os);
            await render(<SheetTabs activeTab="play" onSelect={jest.fn()} />);

            for (const tab of screen.getAllByRole('tab')) {
                expect(tab.props.tabIndex).toBeUndefined();
            }
        },
    );

    it('omits Spells without leaving an empty slot and widens the remaining four tabs', async () => {
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} includeSpells={false} />);
        const tablist = screen.getByLabelText('Sheet sections');
        const tabs = screen.getAllByRole('tab');

        expect(tablist.children).toHaveLength(4);

        expect(tabs).toHaveLength(4);

        for (const tab of tabs) {
            expect(tab).toHaveStyle({ flexGrow: 1 });
        }

        expect(screen.queryByRole('tab', { name: 'Spells' })).toBeNull();
    });

    it('moves selection and focus to the exact destination tab with Arrow, Home, and End keys on web', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const focusedTabIds: (string | undefined)[] = [];
        const focusSpy = jest.spyOn(View.prototype, 'focus').mockImplementation(function (this: {
            props?: { testID?: string };
        }) {
            focusedTabIds.push(this.props?.testID);
        });

        const selected: SheetTab[] = [];
        const { rerender } = await render(
            <SheetTabs
                activeTab="stats"
                includeSpells={false}
                onSelect={(tab) => selected.push(tab)}
            />,
        );

        const keyDown = async (tabName: string, key: string) => {
            const preventDefault = jest.fn();
            await fireEvent(screen.getByRole('tab', { name: tabName }), 'keyDown', {
                key,
                preventDefault,
            });
            return preventDefault;
        };

        // Without Spells, ArrowRight from Stats jumps straight to Gear and focuses Gear.
        expect(await keyDown('Stats', 'ArrowRight')).toHaveBeenCalled();

        expect(selected.at(-1)).toBe('gear');

        await rerender(
            <SheetTabs
                activeTab="play"
                includeSpells={false}
                onSelect={(tab) => selected.push(tab)}
            />,
        );
        await keyDown('Play', 'ArrowLeft');

        expect(selected.at(-1)).toBe('character');

        await keyDown('Play', 'End');

        expect(selected.at(-1)).toBe('character');

        await keyDown('Character', 'Home');

        expect(selected.at(-1)).toBe('play');

        expect(focusedTabIds).toEqual([
            'sheet-tab-gear',
            'sheet-tab-character',
            'sheet-tab-character',
            'sheet-tab-play',
        ]);

        expect(focusSpy).toHaveBeenCalledTimes(4);
    });
});
