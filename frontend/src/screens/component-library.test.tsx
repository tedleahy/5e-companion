import { fireEvent, render, screen } from '@testing-library/react-native';

import { ComponentLibrary } from './component-library';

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
            'OverrideBadge',
            'ArmorRing',
            'VitalsCutout',
            'RailTile',
            'Mark',
            'SheetTabs',
            'SheetPlate',
            'CompactSheetPlate',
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

        const tablists = screen.getAllByLabelText('Sheet sections');

        expect(tablists.length).toBeGreaterThanOrEqual(2);

        const spellsTabs = screen.getAllByRole('tab', { name: 'Spells' });
        await fireEvent.press(spellsTabs[0]);

        expect(spellsTabs[0]).toHaveProp('accessibilityState', { selected: true });
    });
});
