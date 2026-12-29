import { fireEvent, screen, within } from '@testing-library/react-native';

import { characterSheetQueryKey } from '@/api/characters';
import type { SheetTab } from '@/components/sheet-tabs';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { texts } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from '../index';

/** Opens Brenna's sheet on desktop, already loaded, with `tab` in the column beside Play and Stats. */
async function openBeside(tab: SheetTab) {
    const client = createTestQueryClient();
    const queryKey = characterSheetQueryKey('brenna');
    // Keeps the screen from asking the API again, and starts no timer that could drop the sheet
    // before the screen opens or outlast the test.
    client.setQueryDefaults(queryKey, { staleTime: Infinity, gcTime: Infinity });
    client.setQueryData(queryKey, loadSheetFixture('brenna'));
    await setWindow({ width: 1440, fontScale: 1 });
    await renderWithQuery(<CharacterSheetScreen id="brenna" initialTab={tab} />, client);
}

const column = (section: SheetTab) => screen.getByTestId(`sheet-column-${section}`);

/** Everything Play and Stats say, and the name and state of each of their buttons. */
function neighbors() {
    return (['play', 'stats'] as const).map((section) => ({
        texts: texts(column(section)),
        buttons: within(column(section))
            .getAllByRole('button')
            .map(({ props }) => [props.accessibilityLabel, props.accessibilityState]),
    }));
}

describe('Play and Stats on desktop', () => {
    it('stay the same while a search filters Gear', async () => {
        await openBeside('gear');
        const before = neighbors();
        const gear = within(column('gear'));

        expect(gear.getByText('Bedroll')).toBeOnTheScreen();

        await fireEvent.changeText(gear.getByLabelText('Find an item'), 'rope');

        expect(gear.queryByText('Bedroll')).toBeNull();

        expect(gear.getByText('Hempen rope')).toBeOnTheScreen();

        expect(neighbors()).toEqual(before);
    });

    it('stay the same while Show all opens the note in Character', async () => {
        await openBeside('character');
        const character = within(column('character'));
        await fireEvent(
            character.getByTestId('note-text', { includeHiddenElements: true }),
            'layout',
            {
                nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 190 } },
            },
        );
        const before = neighbors();

        await fireEvent.press(character.getByRole('button', { name: 'Show all' }));

        expect(character.getByRole('button', { name: 'Show less' })).toBeExpanded();

        expect(character.getByTestId('note')).toHaveStyle({ height: 210 });

        expect(neighbors()).toEqual(before);
    });
});
