import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import * as Buttons from '@/components/buttons';
import { loadSheetFixture, type SheetFixtureName } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors, offsetShadow } from '@/theme';

import { CharacterTab } from './index';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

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

    it("shows Alarra's features, profile and short note as the mockup's template does", async () => {
        await renderTab('alarra');

        const expectedFeatures = [
            'Cleric 7',
            ...['Spellcasting', 'Wisdom, prepare after a long rest'],
            ...['Channel divinity', 'Two uses, short rest'],
            ...['Destroy undead', 'Turn destroys CR 1/2 and below'],
            'Life domain',
            ...['Disciple of life', "Healing spells restore 2 + the spell's level more"],
            ...['Preserve life', 'Heal 35 hit points, split within 30 ft'],
            ...['Blessed healer', "Healing another also heals 2 + the spell's level"],
            'Human',
            ...['Languages', 'Common and one extra, Dwarvish here'],
            'Acolyte background',
            ...['Shelter of the faithful', 'Care and healing at temples of the faith'],
        ];
        expect(blocks()['Features and traits']).toEqual(expectedFeatures);

        const expectedProfile = [
            ...['Alignment', 'Lawful good'],
            ...['Age', '31'],
            ...['Height', '5 ft 5 in'],
            ...['Appearance', 'Dark hair in a knot, and a sunburst inked on her wrist'],
            'Personality traits',
            'Counts the cost of a slot out loud before she spends it.',
            ...['Ideals', 'The wounded come first.'],
            ...['Bonds', 'The shrine that sent her after Brenna, and Brenna anyway.'],
            'Flaws',
            'Will spend a slot on a stranger before she spends one on herself.',
            'Allies',
            'Brenna Duskhollow, who has the ring. Brother Tamsin, who still writes.',
            ...['Enemies', "The Duskhollow pact's patron, who wants the ring back."],
        ];
        expect(blocks()['About Alarra']).toEqual(expectedProfile);

        const expectedNotes = [
            'Lent Brenna the ring of spell storing in session 12. Get it back after Sunless Crown.',
            'Brother Tamsin wants a report she has not written.',
            'The diamond is for Revivify. Do not spend it.',
        ].join('\n');
        expect(blocks().Notes).toEqual(['Saves as you type', expectedNotes]);
    });

    it("shows Thorn's features as the mockup's template does", async () => {
        await renderTab('thorn');

        const expectedFeatures = [
            'Fighter 8',
            ...['Fighting style: Dueling', '+2 damage with a one-handed weapon'],
            ...['Second wind', 'Heal 1d10+8, short rest'],
            ...['Action surge', 'One extra action, short rest'],
            ...['Extra attack', 'Attack twice with the Attack action'],
            'Champion',
            ...['Improved critical', 'Critical hit on a 19 or 20'],
            ...['Remarkable athlete', 'Half proficiency to Str, Dex and Con checks'],
            'Mountain dwarf',
            ...['Darkvision', 'See 60 ft in dim light'],
            ...['Dwarven resilience', 'Advantage against poison, resistance to it'],
        ];
        expect(blocks()['Features and traits']).toEqual(expectedFeatures);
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

        it('leaves the level-up button without an action', async () => {
            const button = jest.spyOn(Buttons, 'SecondaryButton');

            await renderTab('brenna');

            const props = button.mock.calls
                .map(([props]) => props)
                .find(({ label }) => label === 'Level up to 7');

            expect(props).toBeDefined();

            expect(props?.onPress).toBeUndefined();
        });

        it('has an outlined button that sinks, takes a focus outline, and does nothing yet', async () => {
            jest.replaceProperty(Platform, 'OS', 'web');
            await renderTab('brenna');
            const button = screen.getByRole('button', { name: 'Level up to 7' });
            const cardText = texts(screen.getByTestId('level-up-card'));

            expect(button).toHaveStyle({
                backgroundColor: colors.card,
                borderWidth: 2,
                borderColor: colors.structural,
                boxShadow: offsetShadow(3, 'accent'),
            });

            await fireEvent(button, 'pressIn');

            expect(button).toHaveStyle({ transform: [{ translateX: 3 }, { translateY: 3 }] });

            await fireEvent(button, 'pressOut');
            await fireEvent.press(button);

            expect(texts(screen.getByTestId('level-up-card'))).toEqual(cardText);

            await fireEvent(button, 'focus', { currentTarget: { matches: () => true } });

            expect(button).toHaveStyle({ outlineWidth: 2, outlineColor: colors.structural });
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

    it.each([
        ['unset', EMPTY_PROFILE, null],
        ['empty text', { ...EMPTY_PROFILE, age: '', ideals: '' }, ''],
    ])('draws no block when everything in it is %s', async (_, profile, notes) => {
        await renderTab('thorn', { alignment: null, feature_groups: [], profile, notes });

        expect(blocks()).toEqual({});

        expect(screen.getByTestId('level-up-card')).toBeOnTheScreen();
    });
});
