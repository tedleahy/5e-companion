import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import type { CharacterSheet, SheetWarning } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import type { SheetTab } from '@/components/sheet-tabs';
import { renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from './index';

/** The sheet the mocked API answers with. */
let sheet: CharacterSheet;

beforeEach(async () => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
    process.env.EXPO_PUBLIC_API_TOKEN = 'test-token';
    await setWindow({ width: 820, fontScale: 1 });
    globalThis.fetch = jest.fn(
        async () => ({ ok: true, status: 200, json: async () => sheet }) as Response,
    );
});

afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_TOKEN;
});

/** Lets a response arrive and React Query pass it on. */
async function settle() {
    await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
    });
}

/** Opens a sheet in a window `width` points wide. */
async function open(
    nextSheet: 'brenna' | 'thorn' | CharacterSheet,
    width: number,
    initialTab?: SheetTab,
) {
    sheet = typeof nextSheet === 'string' ? loadSheetFixture(nextSheet) : nextSheet;
    await setWindow({ width });
    const view = await renderWithQuery(
        <CharacterSheetScreen id={sheet.id} initialTab={initialTab} />,
    );
    await settle();
    return view;
}

/** Serves Brenna again with or without her spells, and refreshes the sheet on screen. */
async function refreshBrenna(client: QueryClient, withSpells: boolean) {
    const brenna = loadSheetFixture('brenna');
    sheet = withSpells ? brenna : { ...brenna, spellcasting: [], spells: [] };
    await act(async () => {
        await client.invalidateQueries({ queryKey: characterSheetQueryKey('brenna') });
    });
    await settle();
}

/** The section each column shows, from left to right. */
function columns() {
    return screen
        .queryAllByTestId(/^sheet-column-/)
        .map(({ props }) => props.testID.replace('sheet-column-', ''));
}

const column = (section: SheetTab) => screen.getByTestId(`sheet-column-${section}`);

const tab = (section: SheetTab) => screen.getByTestId(`sheet-tab-${section}`);

it.each([
    ['a caster', 'brenna', 820, undefined, ['play', 'spells']],
    ['a non-caster', 'thorn', 1180, undefined, ['play', 'stats']],
    ['a caster', 'brenna', 1440, undefined, ['play', 'stats', 'spells']],
    ['a non-caster', 'thorn', 1440, undefined, ['play', 'stats', 'gear']],
    ['a Gear link', 'brenna', 820, 'gear', ['play', 'gear']],
    ['a Spells link without spells', 'thorn', 820, 'spells', ['play', 'stats']],
    ['a Stats link', 'brenna', 1440, 'stats', ['play', 'stats', 'spells']],
] as const)(
    'opens %s, %s, in a %i-point window',
    async (_case, name, width, initialTab, expected) => {
        await open(name, width, initialTab);

        expect(columns()).toEqual(expected);

        expect(tab(expected[expected.length - 1])).toHaveProp('accessibilityState', {
            selected: true,
        });

        // Its own section, not just its name.
        expect(
            within(column('play')).getByRole('heading', { name: 'Resources' }),
        ).toBeOnTheScreen();
    },
);

it.each([
    [820, 16, 16],
    [1440, 22, 24],
])(
    'centers equal columns at up to 1440 points in a %i-point window',
    async (width, paddingHorizontal, columnGap) => {
        await open('brenna', width);

        expect(screen.getByTestId('sheet-body')).toHaveStyle({
            maxWidth: 1440,
            alignSelf: 'center',
            paddingHorizontal,
            columnGap,
        });

        for (const section of columns() as SheetTab[]) {
            expect(column(section)).toHaveStyle({ flexGrow: 1, flexShrink: 1, width: 0 });

            expect(column(section).props.contentContainerStyle).toMatchObject({
                paddingTop: 17,
                paddingHorizontal: 12,
                paddingBottom: 16,
                gap: 13,
            });
        }
    },
);

it('keeps the tall plate and the strip out of the columns, and still as one scrolls', async () => {
    await open('brenna', 1440);

    await fireEvent.scroll(column('stats'), {
        nativeEvent: {
            contentOffset: { x: 0, y: 400 },
            contentSize: { width: 430, height: 1700 },
            layoutMeasurement: { width: 430, height: 700 },
        },
    });

    expect(screen.getByTestId('sheet-plate-wide')).toBeOnTheScreen();

    expect(screen.queryByTestId('sheet-plate-compact')).toBeNull();

    // The phone's scroller goes around everything, so it must not move with a finger.
    expect(screen.getByTestId('sheet-scroll')).toHaveProp('scrollEnabled', false);

    for (const section of columns() as SheetTab[]) {
        expect(within(column(section)).queryByTestId('sheet-header')).toBeNull();
    }
});

// Jest has no layout, and these heights are what make the columns scroll instead of growing the page.
it('holds the columns to the space under the header, and lets a phone sheet grow', async () => {
    await open('brenna', 820);
    const scrollContent = () =>
        StyleSheet.flatten(screen.getByTestId('sheet-scroll').props.contentContainerStyle);

    expect(scrollContent()).toMatchObject({ height: '100%' });

    expect(screen.getByTestId('sheet-body')).toHaveStyle({ flexGrow: 1, height: 0 });

    await setWindow({ width: 390 });

    expect(scrollContent()).toMatchObject({ flexGrow: 1 });

    expect(scrollContent().height).toBeUndefined();

    expect(screen.getByTestId('sheet-body')).not.toHaveStyle({ height: 0 });
});

it('leaves pinch zoom working in a browser, which a disabled scroller would block', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('brenna', 820);

    expect(screen.getByTestId('sheet-scroll')).toHaveProp('scrollEnabled', true);
});

it('gives a newly chosen tab a new scroller and leaves the other columns in place', async () => {
    await open('brenna', 1440);
    const [play, stats, spells] = [column('play'), column('stats'), column('spells')];

    await fireEvent.press(tab('gear'));

    expect(columns()).toEqual(['play', 'stats', 'gear']);

    expect(column('gear')).not.toBe(spells);

    expect(column('play')).toBe(play);

    expect(column('stats')).toBe(stats);
});

it('names each column, and ties the selected tab to its panel', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('brenna', 1440);

    expect(column('play')).toHaveProp('role', 'region');

    expect(column('play')).toHaveProp('aria-label', 'Play');

    expect(column('stats')).toHaveProp('role', 'region');

    expect(column('stats')).toHaveProp('aria-label', 'Stats');

    expect(column('spells')).toHaveProp('role', 'tabpanel');

    expect(column('spells')).toHaveProp('aria-label', 'Spells');

    expect(column('spells').props.id).toBeTruthy();

    expect(tab('spells')).toHaveProp('aria-controls', column('spells').props.id);

    // A tab that isn't selected has no panel to point to.
    expect(tab('gear').props['aria-controls']).toBeUndefined();
});

it("ties a phone's selected tab to its panel", async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('brenna', 390);
    await fireEvent.press(tab('gear'));

    const panel = screen.getByLabelText('Gear');

    expect(panel).toHaveProp('role', 'tabpanel');

    expect(panel.props.id).toBeTruthy();

    expect(tab('gear')).toHaveProp('aria-controls', panel.props.id);

    expect(tab('play').props['aria-controls']).toBeUndefined();
});

it.each([
    ['stats', 820],
    ['gear', 1440],
] as const)(
    "moves to %s in a %i-point window when a refresh drops the chosen Spells, and stays there if they're back",
    async (fallback, width) => {
        const { client } = await open('brenna', width, 'spells');

        await refreshBrenna(client, false);

        expect(columns().at(-1)).toBe(fallback);

        await refreshBrenna(client, true);

        expect(tab('spells')).toBeOnTheScreen();

        expect(columns().at(-1)).toBe(fallback);
    },
);

it('shows warnings once and in order at the top of Play, whichever tab is selected', async () => {
    const warnings: SheetWarning[] = [
        { code: 'resource_over_maximum', lead: 'First.', detail: 'One.', target_id: 'res-1' },
        { code: 'unresolved_reference', lead: 'Second.', detail: 'Two.', target_id: 'spell-1' },
    ];
    await open({ ...loadSheetFixture('brenna'), warnings }, 820);
    const expectWarningsInPlay = () => {
        const strips = screen.getAllByTestId('warning-strip');

        expect(strips).toHaveLength(2);

        expect(strips[0]).toHaveTextContent(/^First\. One\./);

        expect(strips[1]).toHaveTextContent(/^Second\. Two\./);

        const [content] = within(column('play')).getAllByTestId(/^(warning-strip|block)$/);

        expect(content).toBe(strips[0]);
    };

    expectWarningsInPlay();

    await fireEvent.press(tab('gear'));

    expectWarningsInPlay();
});

it('ends every column clear of the system navigation bar', async () => {
    await open('brenna', 1440);

    const insets = screen.getAllByTestId('sheet-bottom-inset');

    expect(insets).toHaveLength(3);

    for (const [index, section] of (columns() as SheetTab[]).entries()) {
        expect(within(column(section)).getByTestId('sheet-bottom-inset')).toBe(insets[index]);
    }
});

it('keeps the tab, its button and its keyboard focus as the window crosses 720 points', async () => {
    await open('brenna', 390);
    await fireEvent.press(tab('gear'));
    const gear = tab('gear');

    for (const width of [820, 1180, 1440, 390]) {
        await setWindow({ width });

        // The same button, so a browser leaves focus on it.
        expect(tab('gear')).toBe(gear);

        expect(gear).toHaveProp('accessibilityState', { selected: true });
    }

    expect(columns()).toEqual([]);

    expect(screen.getByLabelText('Gear')).toHaveProp('role', 'tabpanel');
});

it('opens a compact phone out to the tall plates, wide and then narrow', async () => {
    await open('brenna', 390);
    await fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
        nativeEvent: {
            contentOffset: { x: 0, y: 80 },
            contentSize: { width: 390, height: 1700 },
            layoutMeasurement: { width: 390, height: 812 },
        },
    });

    expect(screen.getByTestId('sheet-plate-compact')).toBeOnTheScreen();

    await setWindow({ width: 820 });

    expect(screen.getByTestId('sheet-plate-wide')).toBeOnTheScreen();

    await setWindow({ width: 390 });

    expect(screen.getByTestId('sheet-plate-tall')).toBeOnTheScreen();
});
