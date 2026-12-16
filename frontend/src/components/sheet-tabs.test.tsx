import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, View } from 'react-native';

import { colors, dropShadow, fonts } from '@/theme';

import { SheetTabs, type SheetTab } from './sheet-tabs';

afterEach(() => {
    jest.restoreAllMocks();
});

describe('SheetTabs', () => {
    it('renders all five tabs in a tablist with selected styling and roving tabIndex', async () => {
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

        expect(tabs[0]).toHaveProp('accessibilityState', { selected: true });

        expect(tabs[0]).toHaveProp('tabIndex', 0);

        expect(tabs[0]).toHaveStyle({ backgroundColor: colors.card });

        expect(screen.getByText('Play')).toHaveStyle({
            color: colors.structural,
            fontFamily: fonts.bold,
        });

        expect(tabs[1]).toHaveProp('accessibilityState', { selected: false });

        expect(tabs[1]).toHaveProp('tabIndex', -1);

        expect(tabs[1]).toHaveStyle({ backgroundColor: colors.chipOnPlate });

        await fireEvent.press(tabs[2]);

        expect(onSelect).toHaveBeenCalledWith('spells');
    });

    it('omits Spells when includeSpells is false', async () => {
        await render(<SheetTabs activeTab="play" onSelect={jest.fn()} includeSpells={false} />);
        const tabs = screen.getAllByRole('tab');

        expect(tabs).toHaveLength(4);

        expect(screen.queryByRole('tab', { name: 'Spells' })).toBeNull();
    });

    it('moves selection and focus with Arrow, Home, and End keys on web', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const focus = jest.mocked(
            (View as unknown as { prototype: { focus: () => void } }).prototype.focus,
        );
        focus.mockClear();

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

        // Without Spells, ArrowRight from Stats jumps straight to Gear.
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

        expect(focus).toHaveBeenCalledTimes(4);
    });
});
