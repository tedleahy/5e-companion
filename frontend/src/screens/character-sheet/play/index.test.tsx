import { screen, within } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { renderWithQuery } from '@/test-utils/render-with-query';
import { blocks, headings } from '@/test-utils/sheet-queries';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setWindow } from '@/test-utils/window';

import { PlayTab } from './index';

beforeEach(() => setWindow({ width: 390, fontScale: 1 }));

/** Frame 62's Play: no attacks, and a resource too big for boxes. */
function sparseSheet(): CharacterSheet {
    const sheet = loadSheetFixture('thorn');
    return {
        ...sheet,
        resources: [
            {
                ...sheet.resources[0],
                id: 'lay-on-hands',
                name: 'Lay on hands',
                current: 12,
                maximum: 15,
                reset_on: 'long_rest',
                summary: null,
            },
        ],
        attacks: [],
        actions: sheet.actions.filter(({ kind }) => kind === 'common_actions'),
    };
}

describe('PlayTab', () => {
    it("shows Brenna's resources, attacks and actions as frame 1 does", async () => {
        await renderWithQuery(<PlayTab sheet={loadSheetFixture('brenna')} />);

        expect(headings()).toEqual([
            ['Resources', 2],
            ['Attacks', 2],
            ['Actions', 2],
        ]);

        const expectedResources = [
            'Tap a box to spend',
            ...['Pact magic', 'Two 3rd-level slots, short rest'],
            ...["Dark One's own luck", 'Add 1d10, short rest'],
            ...['Hit dice', 'd8, half recovered on a long rest'],
            ...['Magic initiate', 'Cure wounds once, long rest'],
            ...['Ring of spell storing', 'Stored levels, refilled by hand'],
        ];
        expect(blocks().Resources).toEqual(expectedResources);

        const usesLeft = screen
            .getAllByRole('adjustable')
            .map(({ props }) => [props['aria-label'], props['aria-valuetext']]);
        const expectedUses = [
            ['Pact magic', '1 of 2 left'],
            ["Dark One's own luck", '1 of 1 left'],
            ['Hit dice', '4 of 6 left'],
            ['Magic initiate', '1 of 1 left'],
            ['Ring of spell storing', '3 of 5 left'],
        ];
        expect(usesLeft).toEqual(expectedUses);

        const expectedAttacks = [
            ...['Attack', 'Hit', 'Damage'],
            ...['Pact blade', 'Melee, 5 ft, finesse', '+5', '1d6+2', 'slashing'],
            ...['Dagger', '20/60 ft thrown, finesse', '+5', '1d4+2', 'piercing'],
            ...['Eldritch blast', '120 ft, two beams, pushes 10 ft', '+7', '1d10+4', 'force'],
            ...['Chill touch', '120 ft, no healing for a turn', '+7', '2d8', 'necrotic'],
            ...['Sacred flame', '60 ft, ignores cover, from the feat', '12', 'Dex save'],
            ...['2d8', 'radiant'],
        ];
        expect(blocks().Attacks).toEqual(expectedAttacks);

        const expectedActions = [
            'Action',
            ...['Cure wounds', 'Touch, heals 1d8+1. Two ways to cast.', '2 paths'],
            ...['Cast a spell', 'Eight known, one slot left'],
            ...['Common actions', 'Dash, Disengage, Dodge, Help, Hide, Ready, Search'],
            'Bonus action',
            ...['Hex', 'Move the curse to a new target', 'Active'],
            'Reaction',
            ...['Opportunity attack', 'Pact blade, +5 to hit'],
            'No action needed',
            ...["Devil's sight", 'See through magical darkness, 120 ft'],
            ...["Dark One's blessing", '10 temporary hit points after dropping a foe'],
        ];
        expect(blocks().Actions).toEqual(expectedActions);
    });

    it("gathers Alarra's spell slots into one grid above the other resources", async () => {
        await renderWithQuery(<PlayTab sheet={loadSheetFixture('alarra')} />);

        const expectedResources = [
            'Tap a box to spend',
            ...['Spell slots', 'Long rest', '1st', '2nd', '3rd', '4th'],
            ...['Channel divinity', 'Two uses, short rest'],
            ...['Hit dice', 'd8, half recovered on a long rest'],
        ];
        expect(blocks().Resources).toEqual(expectedResources);
    });

    // On a wide sheet, Spells leaves its slot block out, so Play has to have every slot.
    it.each([720, 1024, 1280])('counts every slot and use once at %i points', async (width) => {
        await setWindow({ width });
        await renderWithQuery(<PlayTab sheet={loadSheetFixture('brenna')} />);
        const counters = () =>
            screen.getAllByRole('adjustable').map(({ props }) => props['aria-label']);

        expect(counters()).toEqual([
            'Pact magic',
            "Dark One's own luck",
            'Hit dice',
            'Magic initiate',
            'Ring of spell storing',
        ]);

        await screen.rerender(<PlayTab sheet={loadSheetFixture('alarra')} />);

        expect(counters()).toEqual([
            '1st-level slots',
            '2nd-level slots',
            '3rd-level slots',
            '4th-level slots',
            'Channel divinity',
            'Hit dice',
        ]);
    });

    it('shows a single level of spell slots as an ordinary row', async () => {
        const sheet = loadSheetFixture('alarra');
        const resources = sheet.resources.filter(
            ({ kind, slot_level }) => kind !== 'spell_slots' || slot_level === 1,
        );
        await renderWithQuery(<PlayTab sheet={{ ...sheet, resources }} />);

        expect(blocks().Resources.slice(0, 5)).toEqual([
            'Tap a box to spend',
            ...['Spell slots', '1st level, long rest'],
            ...['Channel divinity', 'Two uses, short rest'],
        ]);

        expect(screen.queryByTestId('slot-grid')).toBeNull();

        expect(screen.getByRole('adjustable', { name: 'Spell slots' })).toHaveProp(
            'aria-valuetext',
            '3 of 4 left',
        );
    });

    it('leaves Pact magic in its own row, and the grid where the first slots come', async () => {
        const [pactMagic] = loadSheetFixture('brenna').resources;
        const sheet = loadSheetFixture('alarra');
        sheet.resources.unshift(pactMagic);
        await renderWithQuery(<PlayTab sheet={sheet} />);

        expect(blocks().Resources.slice(1, 9)).toEqual([
            ...['Pact magic', 'Two 3rd-level slots, short rest'],
            ...['Spell slots', 'Long rest', '1st', '2nd', '3rd', '4th'],
        ]);

        expect(screen.getByTestId('slot-grid')).toHaveStyle({ borderTopWidth: 1.5 });
    });

    it('leaves out the label of an action type with no actions', async () => {
        await renderWithQuery(<PlayTab sheet={loadSheetFixture('thorn')} />);

        expect(blocks().Actions).toContain('Reaction');

        expect(blocks().Actions).not.toContain('No action needed');
    });

    it("rules every row but the block's first", async () => {
        await renderWithQuery(<PlayTab sheet={loadSheetFixture('thorn')} />);
        const [resources, , actions] = screen.getAllByTestId('block');
        const ruled = { borderTopWidth: 1.5 };

        const [firstResource, ...otherResources] = within(resources).getAllByTestId('resource-row');
        expect(firstResource).not.toHaveStyle(ruled);

        expect(otherResources).toHaveLength(2);

        for (const row of otherResources) expect(row).toHaveStyle(ruled);

        const [firstAction, ...otherActions] = within(actions).getAllByRole('button');
        expect(firstAction).not.toHaveStyle(ruled);

        expect(otherActions).toHaveLength(4);

        for (const row of otherActions) expect(row).toHaveStyle(ruled);
    });

    it("leaves out empty blocks, and the hint when there's no box to tap", async () => {
        await renderWithQuery(<PlayTab sheet={sparseSheet()} />);

        expect(Object.keys(blocks())).toEqual(['Resources', 'Actions']);

        expect(blocks().Resources.slice(0, 2)).toEqual(['Lay on hands', 'Long rest']);

        expect(screen.getByText('12/15')).toBeOnTheScreen();

        expect(screen.queryByText('Tap a box to spend')).toBeNull();
    });

    it.each([
        [390, 'Tap a box to spend'],
        [1279, 'Tap a box to spend'],
        [1280, 'Click a box to spend'],
    ])('words the hint for a %i-point window as "%s"', async (width, hint) => {
        await setWindow({ width });
        await renderWithQuery(<PlayTab sheet={loadSheetFixture('thorn')} />);

        expect(blocks().Resources[0]).toBe(hint);
    });

    it('shows the hint when only some resources have a box to tap', async () => {
        const [layOnHands] = sparseSheet().resources;
        const sheet = loadSheetFixture('thorn');
        await renderWithQuery(
            <PlayTab sheet={{ ...sheet, resources: [layOnHands, ...sheet.resources] }} />,
        );

        expect(screen.getByText('Tap a box to spend')).toBeOnTheScreen();
    });

    it('omits the Resources block when every maximum is zero, even with saved uses', async () => {
        const sheet = loadSheetFixture('thorn');
        const resources = sheet.resources.map((row, index) => ({
            ...row,
            maximum: 0,
            current: index === 0 ? 0 : 5,
        }));
        await renderWithQuery(<PlayTab sheet={{ ...sheet, resources }} />);

        expect(Object.keys(blocks())).toEqual(['Attacks', 'Actions']);

        expect(screen.queryByText('Tap a box to spend')).toBeNull();
    });

    it.each([
        { current: 2, maximum: null, unlimited: false, shown: '2/?' },
        { current: 2, maximum: null, unlimited: true, shown: '∞' },
        { current: 5, maximum: 2, unlimited: false, shown: '5/2' },
    ])('shows $shown without pips or a tap hint', async ({ shown, ...uses }) => {
        const sheet = loadSheetFixture('thorn');
        const resources = [{ ...sheet.resources[0], ...uses }];
        await renderWithQuery(<PlayTab sheet={{ ...sheet, resources }} />);

        expect(screen.getByText(shown)).toBeOnTheScreen();

        expect(screen.queryByRole('adjustable')).toBeNull();

        expect(screen.queryByText('Tap a box to spend')).toBeNull();
    });

    it('leaves out Resources and Actions when a character has none', async () => {
        const sheet = loadSheetFixture('thorn');
        await renderWithQuery(<PlayTab sheet={{ ...sheet, resources: [], actions: [] }} />);

        expect(Object.keys(blocks())).toEqual(['Attacks']);
    });
});
