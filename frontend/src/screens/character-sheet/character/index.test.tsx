import { render, screen, within } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { loadSheetFixture, type SheetFixtureName } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { CharacterTab } from './index';

beforeEach(() => setFontScale(1));

type Element = ReturnType<typeof screen.getByTestId>;

/** Every piece of text inside `element`, in the order it's read. */
function texts(element: Element): string[] {
    return element.children.flatMap((child) => (typeof child === 'string' ? child : texts(child)));
}

/** The text of each block on the tab, under its title. */
function blocks() {
    return Object.fromEntries(
        screen.queryAllByTestId('block').map((block) => {
            const [title, ...rest] = texts(block);
            return [title, rest];
        }),
    );
}

/** Every heading on the tab, with its level. */
function headings() {
    return screen.getAllByRole('heading').map(({ props }) => [props.children, props['aria-level']]);
}

/** Renders a fixture's Character tab with some of its sheet replaced. */
async function renderTab(name: SheetFixtureName, changes: Partial<CharacterSheet> = {}) {
    await render(<CharacterTab sheet={{ ...loadSheetFixture(name), ...changes }} />);
}

const EMPTY_PROFILE: CharacterSheet['profile'] = {
    age: null,
    height: null,
    appearance: null,
    personality_traits: null,
    ideals: null,
    bonds: null,
    flaws: null,
    allies: null,
    enemies: null,
};

const DRAFT = { id: '10', to_level: 7, completed_choices: 3, total_choices: 5 };

describe('CharacterTab', () => {
    it("shows Brenna's level-up, features, profile and notes as frame 15 does", async () => {
        await renderTab('brenna');

        const expectedHeadings = [
            ['Warlock 6', 2],
            ['Features and traits', 2],
            ['About Brenna', 2],
            ['Personality traits', 3],
            ['Ideals', 3],
            ['Bonds', 3],
            ['Flaws', 3],
            ['Allies', 3],
            ['Enemies', 3],
            ['Notes', 2],
        ];
        expect(headings()).toEqual(expectedHeadings);

        const expectedFeatures = [
            'Warlock 6',
            ...['Pact magic', 'Two 3rd-level slots, short rest'],
            ...['Eldritch invocations', "Agonizing blast, Devil's sight, Repelling blast"],
            ...['Pact of the blade', 'Create a pact weapon in hand as an action'],
            'The Fiend',
            ...["Dark One's blessing", '10 temporary hit points after dropping a foe'],
            ...["Dark One's own luck", 'Add 1d10 to a check or save, short rest'],
            'Half-elf',
            ...['Darkvision', 'See 60 ft in dim light'],
            ...['Fey ancestry', "Advantage against charm, and magic can't cause sleep"],
            ...['Skill versatility', 'Two extra skills'],
            'Acolyte background',
            ...['Shelter of the faithful', 'Care and healing at temples of the faith'],
            'Feat, taken at level 4',
            ...['Magic initiate', 'Two cleric cantrips and cure wounds once a day'],
        ];
        expect(blocks()['Features and traits']).toEqual(expectedFeatures);

        const expectedProfile = [
            ...['Alignment', 'Chaotic neutral'],
            ...['Age', '27'],
            ...['Height', '5 ft 7 in'],
            'Appearance',
            'Ash-gray hair, and a brand on her left palm that warms near fiends',
            'Personality traits',
            'Quotes scripture at the worst moments, and means it less every year.',
            ...['Ideals', 'Knowledge is owed to whoever will use it.'],
            'Bonds',
            "The temple that raised her, and the thing that answered when the temple didn't.",
            ...['Flaws', 'Trusts a bargain more than a friend.'],
            ...['Allies', 'Alarra Vane, who knows.'],
            ...['Enemies', 'Brother Tamsin, who suspects.'],
        ];
        expect(blocks()['About Brenna']).toEqual(expectedProfile);

        const { notes } = loadSheetFixture('brenna');
        expect(blocks().Notes).toEqual(['Saves as you type', notes]);
    });

    describe('level-up card', () => {
        it('offers the next level', async () => {
            await renderTab('brenna');

            expect(texts(screen.getByTestId('level-up-card'))).toEqual([
                'Warlock 6',
                'Level up when your table does',
                'Nothing on the sheet changes until you confirm the level-up.',
                'Level up to 7',
            ]);

            expect(screen.getByRole('button', { name: 'Level up to 7' })).toBeOnTheScreen();
        });

        it('names both classes and counts up from their total', async () => {
            await renderTab('vesper');

            expect(screen.getByRole('heading', { name: 'Wizard 5 / Rogue 2' })).toBeOnTheScreen();

            expect(screen.getByRole('button', { name: 'Level up to 8' })).toBeOnTheScreen();
        });

        it('says so when there is no class', async () => {
            await renderTab('thorn', { classes: [], total_level: 0 });

            expect(screen.getByRole('heading', { name: 'No class yet' })).toBeOnTheScreen();

            expect(screen.getByRole('button', { name: 'Level up to 1' })).toBeOnTheScreen();
        });

        it('becomes the draft card while a level-up is in progress', async () => {
            await renderTab('brenna', { level_up_draft: DRAFT });

            expect(headings()[0]).toEqual(['Brenna Duskhollow', 2]);

            expect(
                screen.getByText(
                    'Level 6 to 7, three of five choices made. Nothing changes on the sheet until you confirm.',
                ),
            ).toBeOnTheScreen();

            expect(
                screen.getByRole('button', { name: 'Resume level-up for Brenna Duskhollow' }),
            ).toBeOnTheScreen();

            expect(screen.queryByTestId('level-up-card')).toBeNull();
        });

        it('is gone at level 20', async () => {
            await renderTab('thorn', { total_level: 20 });

            expect(screen.queryByTestId('level-up-card')).toBeNull();
        });
    });

    describe('features and traits', () => {
        it("keeps each of two classes' features under their own labels", async () => {
            await renderTab('vesper');

            const { feature_groups } = loadSheetFixture('vesper');
            const expected = feature_groups.flatMap(({ label, features }) => [
                label,
                ...features.flatMap(({ name, summary }) => [name, summary]),
            ]);
            expect(expected).toEqual(expect.arrayContaining(['Wizard 5', 'Rogue 2']));

            expect(blocks()['Features and traits']).toEqual(expected);
        });

        it('puts chosen options after the summary, and leaves out a line with neither', async () => {
            const feature_groups: CharacterSheet['feature_groups'] = [
                {
                    kind: 'class',
                    label: 'Sorcerer 3',
                    features: [
                        {
                            id: '1',
                            name: 'Metamagic',
                            summary: 'Two options',
                            children: [
                                { id: '2', name: 'Quickened spell' },
                                { id: '3', name: 'Twinned spell' },
                            ],
                        },
                        { id: '4', name: 'Font of magic', summary: null, children: [] },
                    ],
                },
            ];
            await renderTab('thorn', { feature_groups });

            expect(blocks()['Features and traits']).toEqual([
                'Sorcerer 3',
                ...['Metamagic', 'Two options, Quickened spell, Twinned spell'],
                'Font of magic',
            ]);
        });

        it("rules every row but the block's first", async () => {
            await renderTab('thorn');
            const [features] = screen.getAllByTestId('block');
            const [first, ...others] = within(features).getAllByRole('button');
            const ruled = { borderTopWidth: 1.5 };

            expect(first).not.toHaveStyle(ruled);

            expect(others).toHaveLength(7);

            for (const row of others) expect(row).toHaveStyle(ruled);
        });
    });

    describe('about', () => {
        it('leaves out what the player has not written', async () => {
            await renderTab('thorn');

            expect(headings().slice(-1)).toEqual([['About Thorn', 2]]);

            expect(blocks()['About Thorn']).toEqual([
                ...['Alignment', 'Lawful neutral'],
                ...['Age', '73'],
                ...['Height', '4 ft 6 in'],
                ...['Appearance', 'A beard braided with iron rings, one for each debt repaid'],
            ]);
        });

        it('rules each paragraph off from what comes before it', async () => {
            await renderTab('thorn', {
                profile: { ...EMPTY_PROFILE, bonds: 'The forge.', flaws: 'Pride.' },
            });
            const ruled = { borderTopWidth: 1.5, borderTopColor: colors.rule };

            for (const paragraph of screen.getAllByTestId('paragraph')) {
                expect(paragraph).toHaveStyle(ruled);
            }
        });

        it('starts with a paragraph, unruled, when there are no short facts', async () => {
            await renderTab('thorn', {
                alignment: null,
                profile: { ...EMPTY_PROFILE, bonds: 'The forge.', flaws: 'Pride.' },
            });

            expect(blocks()['About Thorn']).toEqual(['Bonds', 'The forge.', 'Flaws', 'Pride.']);

            const [first, second] = screen.getAllByTestId('paragraph');
            expect(first).not.toHaveStyle({ borderTopWidth: 1.5 });

            expect(second).toHaveStyle({ borderTopWidth: 1.5 });
        });
    });

    it('draws no block for a character with nothing to put in it', async () => {
        await renderTab('thorn', {
            alignment: null,
            feature_groups: [],
            profile: EMPTY_PROFILE,
            notes: null,
        });

        expect(blocks()).toEqual({});

        expect(screen.getByTestId('level-up-card')).toBeOnTheScreen();
    });
});
