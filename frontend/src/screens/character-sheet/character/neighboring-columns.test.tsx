import { act, fireEvent, screen, within } from '@testing-library/react-native';

import type { SheetTab } from '@/components/sheet-tabs';
import { renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { texts } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from '../index';

beforeEach(() => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
    process.env.EXPO_PUBLIC_API_TOKEN = 'test-token';
    globalThis.fetch = jest.fn(
        async () =>
            ({ ok: true, status: 200, json: async () => loadSheetFixture('brenna') }) as Response,
    );
});

afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_TOKEN;
});

/** Opens Brenna's sheet on desktop, with `tab` in the column beside Play and Stats. */
async function openBeside(tab: SheetTab) {
    await setWindow({ width: 1440, fontScale: 1 });
    await renderWithQuery(<CharacterSheetScreen id="brenna" initialTab={tab} />);
    // Lets the response arrive and React Query pass it on.
    await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
    });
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
        await fireEvent(character.getByTestId('note-text'), 'layout', {
            nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 190 } },
        });
        const before = neighbors();

        await fireEvent.press(character.getByRole('button', { name: 'Show all' }));

        expect(character.getByRole('button', { name: 'Show less' })).toBeExpanded();

        expect(character.getByTestId('note')).toHaveStyle({ height: 210 });

        expect(neighbors()).toEqual(before);
    });
});
