import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { blocks, headings, texts } from '@/test-utils/sheet-queries';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale, setWindow } from '@/test-utils/window';

import { SpellsTab } from './index';

// A phone, unless a test widens the window.
beforeEach(() => setWindow({ width: 390, fontScale: 1 }));

afterEach(() => jest.restoreAllMocks());

/**
 * Each spell block's note, when it has one, then the names of its spells in order. The summaries
 * and marks come from the server as they are, so only a few tests need to spell them out.
 */
function spellNames(title: string): string[] {
    const block = screen.getAllByTestId('block').find((each) => texts(each)[0] === title);
    if (!block) throw new Error(`No ${title} block`);
    const [, ...note] = texts(within(block).getByTestId('block-head'));
    return [
        ...note,
        ...within(block)
            .getAllByRole('button')
            .map((row) => texts(row)[0]),
    ];
}

describe('SpellsTab', () => {
    it("shows Brenna's casting cards, find field and spell blocks as frame 3 does", async () => {
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);

        expect(headings()).toEqual([
            ['Pact magic', 2],
            ['Magic initiate', 2],
            ['Cantrips', 2],
            ['1st level', 2],
            ['2nd level', 2],
            ['3rd level', 2],
        ]);

        const [pactCard, featCard] = screen.getAllByTestId('casting-card');
        expect(texts(pactCard)).toEqual([
            ...['Pact magic', 'Warlock 6'],
            ...['Cha', 'Ability', '15', 'Save DC', '+7', 'Attack'],
            ...['Two slots', 'Always cast at 3rd level, short rest'],
        ]);

        expect(within(pactCard).getByTestId('resource-row')).not.toHaveStyle({
            borderTopWidth: 1.5,
        });

        expect(within(pactCard).getByRole('adjustable', { name: 'Two slots' })).toHaveProp(
            'aria-valuetext',
            '1 of 2 left',
        );

        expect(texts(featCard)).toEqual([
            ...['Magic initiate', 'Feat'],
            ...['Wis', 'Ability', '12', 'Save DC', '+4', 'Attack'],
            ...['One casting', 'Cure wounds, once per long rest'],
        ]);

        expect(within(featCard).getByTestId('resource-row')).not.toHaveStyle({
            borderTopWidth: 1.5,
        });

        expect(within(featCard).getByRole('adjustable', { name: 'One casting' })).toHaveProp(
            'aria-valuetext',
            '1 of 1 left',
        );

        expect(screen.getByLabelText('Find a spell')).toHaveProp('placeholder', 'Find a spell');

        const expectedCantrips = [
            'At will',
            ...['Chill touch', 'Eldritch blast', 'Guidance', 'Prestidigitation', 'Sacred flame'],
        ];
        expect(spellNames('Cantrips')).toEqual(expectedCantrips);

        // One block in full, to show each row's summary and marks. The others list only names.
        const expectedFirst = [
            'Cast at 3rd',
            ...['Armor of Agathys', 'Action, self, 1 hour'],
            ...['Charm person', 'Action, 30 ft, Wis save 15'],
            ...[
                'Cure wounds',
                'Action, touch. Cast at 1st by the feat, at 2nd from the ring.',
                '2 paths',
            ],
            ...['Hex', 'Bonus action, 90 ft, concentration', 'Active'],
        ];
        expect(blocks()['1st level']).toEqual(expectedFirst);

        const expectedSecond = ['Cast at 3rd', 'Invisibility', 'Mirror image', 'Scorching ray'];
        expect(spellNames('2nd level')).toEqual(expectedSecond);

        expect(spellNames('3rd level')).toEqual(['Fireball']);
    });

    it("shows Alarra's Cleric card, spell slots block and prepared spells as frame 8 does", async () => {
        await render(<SpellsTab sheet={loadSheetFixture('alarra')} />);

        expect(headings()).toEqual([
            ['Cleric', 2],
            ['Spell slots', 2],
            ['Cantrips', 2],
            ['1st level', 2],
            ['2nd level', 2],
            ['3rd level', 2],
            ['4th level', 2],
        ]);

        const clericCard = screen.getByTestId('casting-card');
        expect(texts(clericCard)).toEqual([
            ...['Cleric', 'Level 7'],
            ...['Wis', 'Ability', '15', 'Save DC', '+7', 'Attack'],
            ...['11 of 11 prepared', "Plus 7 Life domain spells, which don't count", 'Change'],
        ]);

        expect(within(clericCard).getByTestId('preparation-row')).not.toHaveStyle({
            borderTopWidth: 1.5,
        });

        expect(
            within(clericCard).getByRole('button', { name: 'Change prepared Cleric spells' }),
        ).toBeOnTheScreen();

        expect(within(clericCard).queryByRole('adjustable')).toBeNull();

        expect(blocks()['Spell slots']).toEqual([
            'Long rest',
            ...['1st level', '3 of 4 left'],
            ...['2nd level', '3 of 3 left'],
            ...['3rd level', '2 of 3 left'],
            ...['4th level', '1 of 1 left'],
        ]);

        const slotControls = screen
            .getAllByRole('adjustable')
            .map(({ props }) => [props['aria-label'], props['aria-valuetext']]);
        expect(slotControls).toEqual([
            ['1st-level slots', '3 of 4 left'],
            ['2nd-level slots', '3 of 3 left'],
            ['3rd-level slots', '2 of 3 left'],
            ['4th-level slots', '1 of 1 left'],
        ]);

        expect(screen.getByLabelText('Find a prepared spell')).toHaveProp(
            'placeholder',
            'Find a prepared spell',
        );

        const expectedCantrips = [
            'At will',
            ...['Guidance', 'Sacred flame', 'Spare the dying', 'Thaumaturgy'],
        ];
        expect(spellNames('Cantrips')).toEqual(expectedCantrips);

        // Domain spells come first because the API sends them first, not because the tab sorts.
        const expectedFirst = [
            '3 slots left',
            ...['Bless', 'Cure wounds', 'Healing word', 'Sanctuary', 'Shield of faith'],
        ];
        expect(spellNames('1st level')).toEqual(expectedFirst);

        // Domain is a server mark that Brenna's spells don't carry.
        const bless = screen.getAllByRole('button').find((row) => texts(row)[0] === 'Bless');
        expect(within(bless!).getByText('Domain')).toBeOnTheScreen();

        const expectedSecond = [
            '3 slots left',
            ...[
                'Lesser restoration',
                'Spiritual weapon',
                'Aid',
                'Hold person',
                'Prayer of healing',
            ],
        ];
        expect(spellNames('2nd level')).toEqual(expectedSecond);

        const expectedThird = [
            '2 slots left',
            ...[
                'Beacon of hope',
                'Revivify',
                'Dispel magic',
                'Mass healing word',
                'Spirit guardians',
            ],
        ];
        expect(spellNames('3rd level')).toEqual(expectedThird);

        const expectedFourth = ['1 slot left', 'Death ward', 'Banishment', 'Freedom of movement'];
        expect(spellNames('4th level')).toEqual(expectedFourth);
    });

    it("hides Vesper's unprepared spellbook spells and omits the always-prepared subtitle", async () => {
        await render(<SpellsTab sheet={loadSheetFixture('vesper')} />);

        const wizardCard = screen.getByTestId('casting-card');
        expect(texts(wizardCard)).toEqual([
            ...['Wizard', 'Level 5'],
            ...['Int', 'Ability', '14', 'Save DC', '+6', 'Attack'],
            ...['8 of 8 prepared', 'Change'],
        ]);

        expect(blocks()['Spell slots']).toEqual([
            'Long rest',
            ...['1st level', '2 of 4 left'],
            ...['2nd level', '1 of 3 left'],
            ...['3rd level', '1 of 2 left'],
        ]);

        const expectedCantrips = [
            'At will',
            ...['Fire bolt', 'Mage hand', 'Message', 'Minor illusion'],
        ];
        expect(spellNames('Cantrips')).toEqual(expectedCantrips);

        const expectedFirst = ['2 slots left', 'Charm person', 'Mage armor', 'Shield'];
        expect(spellNames('1st level')).toEqual(expectedFirst);

        const expectedSecond = ['1 slot left', 'Detect thoughts', 'Flaming sphere', 'Misty step'];
        expect(spellNames('2nd level')).toEqual(expectedSecond);

        expect(spellNames('3rd level')).toEqual(['1 slot left', 'Clairvoyance', 'Counterspell']);

        for (const hidden of [
            'Comprehend languages',
            'Detect magic',
            'Disguise self',
            'Find familiar',
            'Identify',
            'Invisibility',
        ]) {
            expect(screen.queryByText(hidden)).toBeNull();
        }
    });

    it("rules every slot row and spell row except each block's first", async () => {
        await render(<SpellsTab sheet={loadSheetFixture('alarra')} />);
        const [slotsBlock, cantripsBlock] = screen.getAllByTestId('block');
        const ruled = { borderTopWidth: 1.5 };

        const [firstSlot, ...otherSlots] = within(slotsBlock).getAllByTestId('resource-row');
        expect(firstSlot).not.toHaveStyle(ruled);

        expect(otherSlots).toHaveLength(3);

        for (const row of otherSlots) expect(row).toHaveStyle(ruled);

        const [firstSpell, ...otherSpells] = within(cantripsBlock).getAllByRole('button');
        expect(firstSpell).not.toHaveStyle(ruled);

        expect(otherSpells).toHaveLength(3);

        for (const row of otherSpells) expect(row).toHaveStyle(ruled);
    });

    it('shows dashes when casting statistics are unknown', async () => {
        const sheet = loadSheetFixture('brenna');
        const unknown = { value: null, calculated: null, override: null };
        sheet.spellcasting = [
            {
                ...sheet.spellcasting[0],
                ability: null,
                save_dc: unknown,
                attack_bonus: unknown,
                resource_ids: [],
            },
        ];
        await render(<SpellsTab sheet={sheet} />);

        const tiles = within(screen.getByTestId('casting-card'))
            .getAllByTestId('number-tile')
            .map(({ props }) => props['aria-label']);
        expect(tiles).toEqual(['Ability not set', 'Save DC not set', 'Attack not set']);
    });

    it('formats preparation edge cases: unknown limit, singular subclass, and missing subclass', async () => {
        const sheet = loadSheetFixture('alarra');
        const base = sheet.spellcasting[0];
        sheet.spellcasting = [
            {
                ...base,
                id: 'cleric-one',
                preparation: { prepared: 4, limit: null, always_prepared: 1 },
                resource_ids: [],
            },
            {
                ...base,
                id: 'druid-two',
                name: 'Druid',
                detail: 'Level 3',
                preparation: { prepared: 5, limit: 6, always_prepared: 2 },
                resource_ids: [],
            },
        ];
        await render(<SpellsTab sheet={sheet} />);

        const [clericCard, druidCard] = screen.getAllByTestId('casting-card');
        expect(texts(clericCard)).toContain('4 prepared');

        expect(texts(clericCard)).toContain("Plus 1 Life domain spell, which doesn't count");

        expect(texts(druidCard)).toContain('5 of 6 prepared');

        expect(texts(druidCard)).toContain("Plus 2 always-prepared spells, which don't count");
    });

    it('handles singular, unknown, unlimited and distinct-named resources on casting cards', async () => {
        const sheet = loadSheetFixture('brenna');
        const [pact] = sheet.resources;
        sheet.resources = [
            { ...pact, id: 'pact-one', current: 1, maximum: 1, slot_level: 1 },
            {
                ...pact,
                id: 'pact-unknown',
                current: 2,
                maximum: null,
                unlimited: false,
                slot_level: null,
                summary: 'Recovered on a short rest',
            },
            {
                id: 'distinct-res',
                kind: 'other',
                name: 'Mystic arcanum',
                current: 1,
                maximum: 1,
                unlimited: false,
                reset_on: 'long_rest',
                slot_level: null,
                summary: '6th-level spell once, long rest',
            },
            {
                id: 'card-named-plural',
                kind: 'other',
                name: 'Magic initiate',
                current: 2,
                maximum: 2,
                unlimited: false,
                reset_on: 'long_rest',
                slot_level: null,
                summary: 'Two castings, long rest',
            },
            {
                id: 'card-named-unlimited',
                kind: 'other',
                name: 'Magic initiate',
                current: 0,
                maximum: null,
                unlimited: true,
                reset_on: 'long_rest',
                slot_level: null,
                summary: null,
            },
        ];
        sheet.spellcasting = [
            {
                ...sheet.spellcasting[0],
                resource_ids: ['pact-one', 'pact-unknown', 'distinct-res'],
            },
            {
                ...sheet.spellcasting[1],
                resource_ids: ['card-named-plural', 'card-named-unlimited'],
            },
        ];
        await render(<SpellsTab sheet={sheet} />);

        const [pactCard, featCard] = screen.getAllByTestId('casting-card');
        expect(texts(pactCard)).toEqual([
            ...['Pact magic', 'Warlock 6'],
            ...['Cha', 'Ability', '15', 'Save DC', '+7', 'Attack'],
            ...['One slot', 'Always cast at 1st level, short rest'],
            ...['Pact slots', 'Recovered on a short rest', '\u2212', '2', '/', '?', '+'],
            ...['Mystic arcanum', '6th-level spell once, long rest'],
        ]);

        const [pactFirst, pactSecond, pactThird] = within(pactCard).getAllByTestId('resource-row');
        expect(pactFirst).not.toHaveStyle({ borderTopWidth: 1.5 });

        expect(pactSecond).toHaveStyle({ borderTopWidth: 1.5 });

        expect(pactThird).toHaveStyle({ borderTopWidth: 1.5 });

        expect(texts(featCard)).toEqual([
            ...['Magic initiate', 'Feat'],
            ...['Wis', 'Ability', '12', 'Save DC', '+4', 'Attack'],
            ...['Two castings', 'Two castings, long rest'],
            ...['Uses', 'Long rest', '∞'],
        ]);
    });

    it('omits zero-maximum pools from cards, slot blocks and spell level notes', async () => {
        const sheet = loadSheetFixture('brenna');
        const resources = sheet.resources.map((row) => ({ ...row, maximum: 0 }));
        await render(<SpellsTab sheet={{ ...sheet, resources }} />);

        expect(screen.queryByTestId('resource-row')).toBeNull();

        expect(screen.queryByText('Cast at 3rd')).toBeNull();

        const cleric = loadSheetFixture('alarra');
        cleric.resources = cleric.resources.map((row) => ({ ...row, maximum: 0 }));
        await screen.rerender(<SpellsTab sheet={cleric} />);

        expect(screen.queryByText('Spell slots')).toBeNull();

        expect(screen.queryByText(/slots? left/)).toBeNull();
    });

    it('shows unknown, unlimited and spent spell slots, and stacks slot rows at large text sizes', async () => {
        const sheet = loadSheetFixture('alarra');
        const [first, second, third] = sheet.resources.filter(({ kind }) => kind === 'spell_slots');
        sheet.resources = [
            { ...first, current: 2, maximum: null, unlimited: false, reset_on: 'short_rest' },
            { ...second, current: 0, maximum: null, unlimited: true, reset_on: 'long_rest' },
            { ...third, current: 0, maximum: 3, unlimited: false, reset_on: 'long_rest' },
        ];
        await render(<SpellsTab sheet={sheet} />);

        expect(blocks()['Spell slots']).toEqual([
            'Short rest',
            ...['1st level', '2 left', '\u2212', '2', '/', '?', '+'],
            ...['2nd level', 'Unlimited', '∞'],
            ...['3rd level', '0 of 3 left'],
        ]);

        expect(
            screen.getByRole('button', { name: 'Spend 1 from 1st-level slots' }),
        ).toBeOnTheScreen();

        expect(
            screen.getByRole('button', { name: 'Restore 1 to 1st-level slots' }),
        ).toBeOnTheScreen();

        expect(blocks()['1st level'][0]).toBe('2 slots left');

        expect(blocks()['2nd level'][0]).toBe('Unlimited');

        expect(blocks()['3rd level'][0]).toBe('0 slots left');

        const slots = within(screen.getAllByTestId('block')[0]);
        expect(slots.getAllByTestId('resource-line')[0]).toHaveStyle({ flexDirection: 'row' });

        expect(screen.getByTestId('preparation-row')).toHaveStyle({ flexDirection: 'row' });

        await setFontScale(1.5);

        expect(slots.getAllByTestId('resource-line')[0]).toHaveStyle({ flexDirection: 'column' });

        expect(screen.getByTestId('preparation-row')).toHaveStyle({ flexDirection: 'column' });
    });

    it('keeps a spell when at least one path is prepared, preserves API level order including high levels, and groups null levels', async () => {
        const sheet = loadSheetFixture('alarra');
        const cureWounds = loadSheetFixture('brenna').spells.find(
            ({ name }) => name === 'Cure wounds',
        )!;
        sheet.spells = [
            {
                name: 'True resurrection',
                level: 9,
                summary: '1 hour, touch',
                marks: [],
                paths: [
                    {
                        id: 'high-level-path',
                        casting_source_id: sheet.spellcasting[0].id,
                        prepared: true,
                        cast_at_level: null,
                        uses_resource_id: null,
                    },
                ],
            },
            {
                ...cureWounds,
                paths: [
                    { ...cureWounds.paths[0], prepared: false },
                    { ...cureWounds.paths[1], prepared: true },
                ],
            },
            {
                name: 'Starlight tether',
                level: null,
                summary: 'Action, 30 ft',
                marks: [],
                paths: [
                    {
                        id: 'custom-path',
                        casting_source_id: null,
                        prepared: true,
                        cast_at_level: null,
                        uses_resource_id: null,
                    },
                ],
            },
        ];
        await render(<SpellsTab sheet={sheet} />);

        expect(Object.keys(blocks())).toEqual([
            'Spell slots',
            '9th level',
            '1st level',
            'Other spells',
        ]);

        expect(blocks()['9th level']).toEqual(['True resurrection', '1 hour, touch']);

        expect(blocks()['1st level']).toContain('Cure wounds');

        expect(blocks()['Other spells']).toEqual(['Starlight tether', 'Action, 30 ft']);
    });

    it('omits the find field and spell blocks when there are no castable spells, and omits cards when there are none', async () => {
        const castingOnly: CharacterSheet = {
            ...loadSheetFixture('vesper'),
            spells: loadSheetFixture('vesper').spells.map((spell) => ({
                ...spell,
                paths: spell.paths.map((path) => ({ ...path, prepared: false })),
            })),
        };
        await render(<SpellsTab sheet={castingOnly} />);

        expect(screen.getAllByTestId('casting-card')).toHaveLength(1);

        expect(Object.keys(blocks())).toEqual(['Spell slots']);

        expect(screen.queryByLabelText(/Find a/i)).toBeNull();

        const spellsOnly: CharacterSheet = {
            ...loadSheetFixture('brenna'),
            spellcasting: [],
            resources: [],
        };
        await screen.rerender(<SpellsTab sheet={spellsOnly} />);

        expect(screen.queryByTestId('casting-card')).toBeNull();

        expect(screen.getByLabelText('Find a spell')).toBeOnTheScreen();

        expect(Object.keys(blocks())).toEqual(['Cantrips', '1st level', '2nd level', '3rd level']);
    });

    it('filters spells live case-insensitively, updates Pact notes, clears search and shows a no-matches message', async () => {
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);
        const input = screen.getByLabelText('Find a spell');

        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();

        await fireEvent.changeText(input, '  BALL  ');

        expect(Object.keys(blocks())).toEqual(['3rd level']);

        expect(screen.getByText('Fireball')).toBeOnTheScreen();

        expect(screen.queryByText('Hex')).toBeNull();

        await fireEvent.changeText(input, 'Cure wounds');

        expect(Object.keys(blocks())).toEqual(['1st level']);

        expect(blocks()['1st level']).toEqual([
            'Cure wounds',
            'Action, touch. Cast at 1st by the feat, at 2nd from the ring.',
            '2 paths',
        ]);

        await fireEvent.changeText(input, 'zzz');

        expect(screen.queryByTestId('block')).toBeNull();

        expect(screen.getByText('No spells match “zzz”')).toBeOnTheScreen();

        await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));

        expect(input).toHaveProp('value', '');

        expect(Object.keys(blocks())).toEqual(['Cantrips', '1st level', '2nd level', '3rd level']);

        expect(blocks()['1st level'][0]).toBe('Cast at 3rd');
    });

    it('uses prepared search copy even when the preparing casting source is not first', async () => {
        const sheet = loadSheetFixture('brenna');
        const [cleric] = loadSheetFixture('alarra').spellcasting;
        sheet.spellcasting = [sheet.spellcasting[0], { ...cleric, resource_ids: [] }];
        await render(<SpellsTab sheet={sheet} />);

        const input = screen.getByLabelText('Find a prepared spell');
        expect(input).toHaveProp('placeholder', 'Find a prepared spell');

        await fireEvent.changeText(input, 'zzz');

        expect(screen.getByText('No prepared spells match “zzz”')).toBeOnTheScreen();
    });

    it('tells native screen readers when nothing matches', async () => {
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);

        await fireEvent.changeText(screen.getByLabelText('Find a spell'), 'zzz');

        expect(announce).toHaveBeenCalledWith('No spells match “zzz”');
    });

    it('keeps a live region mounted on the web, so the no-match message is read', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);
        const region = screen.getByRole('status');

        expect(region).toHaveTextContent('');

        await fireEvent.changeText(screen.getByLabelText('Find a spell'), 'zzz');

        expect(screen.getByRole('status')).toBe(region);

        expect(region).toHaveTextContent('No spells match “zzz”');

        await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));

        expect(screen.getByRole('status')).toBe(region);

        expect(region).toHaveTextContent('');
    });

    it('resets the find field when switching to another character, and back', async () => {
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);
        await fireEvent.changeText(screen.getByLabelText('Find a spell'), 'fire');

        expect(Object.keys(blocks())).toEqual(['3rd level']);

        await screen.rerender(<SpellsTab sheet={loadSheetFixture('alarra')} />);

        expect(screen.getByLabelText('Find a prepared spell')).toHaveProp('value', '');

        expect(Object.keys(blocks())).toEqual([
            'Spell slots',
            'Cantrips',
            '1st level',
            '2nd level',
            '3rd level',
            '4th level',
        ]);

        await screen.rerender(<SpellsTab sheet={loadSheetFixture('brenna')} />);

        expect(screen.getByLabelText('Find a spell')).toHaveProp('value', '');

        expect(Object.keys(blocks())).toEqual(['Cantrips', '1st level', '2nd level', '3rd level']);
    });
});

/** Every column, from the narrowest window of each wide layout. */
const WIDE = [720, 1024, 1280];

/** A Cleric who also took Magic initiate, so only the first of two casting cards prepares spells. */
function preparingWithFeat(): CharacterSheet {
    const sheet = loadSheetFixture('alarra');
    const [, featCard] = loadSheetFixture('brenna').spellcasting;
    return { ...sheet, spellcasting: [...sheet.spellcasting, { ...featCard, resource_ids: [] }] };
}

/** Brenna with a third casting card, which has uses of its own. */
function threeCastingCards(): CharacterSheet {
    const sheet = loadSheetFixture('brenna');
    const [, featCard] = sheet.spellcasting;
    const ringCard = { ...featCard, id: 'ring', resource_ids: ['brenna-res-ring'] };
    return { ...sheet, spellcasting: [...sheet.spellcasting, ringCard] };
}

describe('SpellsTab beside Play', () => {
    it.each(WIDE)('keeps card counters but no slot block in a %i-point window', async (width) => {
        await setWindow({ width });
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);

        const expectedCards = [
            [
                ...['Pact magic', 'Warlock 6'],
                ...['Cha', 'Ability', '15', 'Save DC', '+7', 'Attack'],
                ...['Two slots', 'Always cast at 3rd level, short rest'],
            ],
            [
                ...['Magic initiate', 'Feat'],
                ...['Wis', 'Ability', '12', 'Save DC', '+4', 'Attack'],
                ...['One casting', 'Cure wounds, once per long rest'],
            ],
        ];
        expect(screen.getAllByTestId('casting-card').map(texts)).toEqual(expectedCards);

        expect(screen.getAllByRole('adjustable').map(({ props }) => props['aria-label'])).toEqual([
            'Two slots',
            'One casting',
        ]);

        expect(blocks()['1st level']).toContain('2 paths');

        await screen.rerender(<SpellsTab sheet={loadSheetFixture('alarra')} />);

        expect(Object.keys(blocks())).toEqual([
            'Cantrips',
            '1st level',
            '2nd level',
            '3rd level',
            '4th level',
        ]);

        expect(screen.queryByRole('adjustable')).toBeNull();

        expect(texts(screen.getByTestId('casting-card')).slice(-3)).toEqual([
            '11 of 11 prepared',
            "Plus 7 Life domain spells, which don't count",
            'Change',
        ]);

        // A note, not a counter to spend from.
        expect(blocks()['1st level'][0]).toBe('3 slots left');
    });

    it('drops and restores the slot block as the window crosses 720, keeping the search', async () => {
        await render(<SpellsTab sheet={loadSheetFixture('alarra')} />);
        await fireEvent.changeText(screen.getByLabelText('Find a prepared spell'), 'bless');

        expect(Object.keys(blocks())).toEqual(['Spell slots', '1st level']);

        await setWindow({ width: 720 });

        expect(Object.keys(blocks())).toEqual(['1st level']);

        await setWindow({ width: 719 });

        expect(Object.keys(blocks())).toEqual(['Spell slots', '1st level']);

        expect(screen.getByLabelText('Find a prepared spell')).toHaveProp('value', 'bless');
    });

    it('puts casting cards side by side from 1024, and stacks them below it', async () => {
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);
        const cards = () => screen.getByTestId('casting-cards');

        // The phone the test starts on.
        expect(cards()).toHaveStyle({ flexDirection: 'column' });

        await setWindow({ width: 1023 });

        expect(cards()).toHaveStyle({ flexDirection: 'column' });

        await setWindow({ width: 1024 });

        expect(cards()).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap', gap: 12 });

        // Two to a row.
        for (const card of screen.getAllByTestId('casting-card')) {
            expect(card).toHaveStyle({ flexBasis: '40%', flexGrow: 1 });
        }
    });

    it('gives an odd last card its whole row and the layout of a card on its own', async () => {
        await setWindow({ width: 1280 });
        await render(<SpellsTab sheet={threeCastingCards()} />);
        const cards = screen.getAllByTestId('casting-card');
        const lines = cards.map((card) => texts(within(card).getByTestId('resource-line')));

        expect(lines).toEqual([
            ['Two slots'],
            ['One casting'],
            ['Ring of spell storing', 'Stored levels, refilled by hand'],
        ]);

        for (const card of cards.slice(0, 2)) expect(card).toHaveStyle({ flexBasis: '40%' });

        expect(cards[2]).toHaveStyle({ width: '100%' });

        expect(cards[2]).not.toHaveStyle({ flexBasis: '40%' });
    });

    it('stacks casting cards again when enlarged text needs the width', async () => {
        await setWindow({ width: 1440, fontScale: 1.3 });
        await render(<SpellsTab sheet={loadSheetFixture('brenna')} />);

        expect(screen.getByTestId('casting-cards')).toHaveStyle({ flexDirection: 'row' });

        await setFontScale(1.5);

        expect(screen.getByTestId('casting-cards')).toHaveStyle({ flexDirection: 'column' });
    });

    it('gives a hint its own line only in a card that shares its row', async () => {
        const brenna = loadSheetFixture('brenna');
        await render(<SpellsTab sheet={brenna} />);
        const lines = () => screen.getAllByTestId('resource-line').map(texts);
        const besideUses = [
            ['Two slots', 'Always cast at 3rd level, short rest'],
            ['One casting', 'Cure wounds, once per long rest'],
        ];

        expect(lines()).toEqual(besideUses);

        await setWindow({ width: 1023 });

        expect(lines()).toEqual(besideUses);

        await setWindow({ width: 1024 });

        expect(lines()).toEqual([['Two slots'], ['One casting']]);

        const pactOnly = { ...brenna, spellcasting: brenna.spellcasting.slice(0, 1) };
        await screen.rerender(<SpellsTab sheet={pactOnly} />);

        expect(lines()).toEqual(besideUses.slice(0, 1));
    });

    it('puts Change under the prepared total only in a card that shares its row', async () => {
        await setWindow({ width: 1280 });
        await render(<SpellsTab sheet={loadSheetFixture('alarra')} />);
        const preparation = () => screen.getByTestId('preparation-row');

        expect(preparation()).toHaveStyle({ flexDirection: 'row' });

        await screen.rerender(<SpellsTab sheet={preparingWithFeat()} />);

        expect(preparation()).toHaveStyle({ flexDirection: 'column' });

        await setWindow({ width: 820 });

        expect(preparation()).toHaveStyle({ flexDirection: 'row' });
    });
});
