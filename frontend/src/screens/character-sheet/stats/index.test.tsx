import { fireEvent, render, screen, within } from '@testing-library/react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { CharacterSheetScreen } from '@/screens/character-sheet';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { StatsTab } from './index';

beforeEach(() => setFontScale(1));

const hidden = { includeHiddenElements: true };

type Element = ReturnType<typeof screen.getByTestId>;

/** Every piece of text inside `element`, in the order it's read. */
function texts(element: Element): string[] {
    return element.children.flatMap((child) => (typeof child === 'string' ? child : texts(child)));
}

/** Each block on the tab, keyed by its heading. */
function blocksByTitle() {
    return Object.fromEntries(
        screen.queryAllByTestId('block').map((block) => {
            const [title] = texts(block);
            return [title, block];
        }),
    );
}

/** Builds a sparse sheet with unset ability scores, saves, skills, passives and no proficiencies. */
function sparseSheet(): CharacterSheet {
    const sheet = loadSheetFixture('thorn');
    const unset = { value: null, calculated: null, override: null };
    return {
        ...sheet,
        proficiency_bonus: 2,
        abilities: sheet.abilities.map(({ ability }) => ({ ability, score: null, modifier: null })),
        saving_throws: sheet.saving_throws.map(({ ability }) => ({
            ability,
            proficient: false,
            bonus: unset,
        })),
        skills: sheet.skills.map((skill) => ({
            ...skill,
            rank: null,
            rank_overridden: false,
            bonus: unset,
        })),
        skills_note: null,
        passives: { perception: null, investigation: null, insight: null },
        proficiencies: [],
        languages: [],
    };
}

describe('StatsTab', () => {
    it("shows Alarra's five blocks in order as frame 10 does, with the override legend and no edit controls", async () => {
        await render(<StatsTab sheet={loadSheetFixture('alarra')} />);

        const headings = screen
            .getAllByRole('heading')
            .map(({ props }) => [props.children, props['aria-level']]);

        expect(headings).toEqual([
            ['Abilities', 2],
            ['Saving throws', 2],
            ['Skills', 2],
            ['Passive scores', 2],
            ['Proficiencies and languages', 2],
        ]);

        const blocks = blocksByTitle();

        expect(within(blocks.Abilities).getByText('Proficiency +3')).toBeOnTheScreen();

        expect(within(blocks.Abilities).getAllByTestId('ability-tile')).toHaveLength(6);

        const saves = within(blocks['Saving throws']).getAllByRole('button');

        expect(saves.map((button) => button.props.accessibilityLabel)).toEqual([
            'Strength +2, not proficient',
            'Dexterity +0, not proficient',
            'Constitution +2, not proficient',
            'Intelligence +0, not proficient',
            'Wisdom +7, proficient',
            'Charisma +4, proficient',
        ]);

        const legend = within(blocks.Skills).getByTestId('skill-legend');

        expect(legend).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });

        expect(texts(legend)).toEqual(['None', 'Half', 'Proficient', 'Expertise', 'Set by you']);

        const [noneItem, halfItem, proficientItem, expertiseItem, overrideItem] =
            legend.children as Element[];

        expect(within(noneItem).getByTestId('rank-shape', hidden)).toBeOnTheScreen();

        expect(within(noneItem).queryByTestId('rank-fill', hidden)).toBeNull();

        expect(within(halfItem).getByTestId('rank-fill', hidden)).toHaveStyle({
            width: '50%',
            height: '100%',
        });

        expect(within(proficientItem).getByTestId('rank-fill', hidden)).toHaveStyle({
            width: '100%',
            height: '100%',
        });

        expect(within(expertiseItem).getByTestId('rank-fill', hidden)).toHaveStyle({
            width: 6,
            height: 6,
        });

        expect(within(overrideItem).getByTestId('override-badge', hidden)).toBeOnTheScreen();

        const skills = within(blocks.Skills).getAllByRole('button');

        expect(skills).toHaveLength(18);

        expect(
            within(blocks.Skills).getByRole('button', {
                name: 'Medicine +9, proficient, set by you',
            }),
        ).toBeOnTheScreen();

        const passives = within(blocks['Passive scores']).getAllByTestId('number-tile');

        expect(passives.map((tile) => tile.props['aria-label'])).toEqual([
            'Perception 14',
            'Investigation 10',
            'Insight 17',
        ]);

        const profs = within(blocks['Proficiencies and languages'])
            .getAllByTestId('labeled-value')
            .map(texts);

        expect(profs).toEqual([
            ['Armor', 'Light armor, medium armor, heavy armor, shields'],
            ['Weapons', 'Simple weapons'],
            ['Tools', 'None'],
            ['Languages', 'Common, Celestial, Dwarvish, Infernal'],
        ]);

        expect(screen.queryByText('Edit')).toBeNull();

        expect(screen.queryByText('Add a proficiency')).toBeNull();

        expect(screen.queryByText('Add a language')).toBeNull();
    });

    it('omits Set by you from the legend without overrides, and includes it for a saving throw override', async () => {
        const brenna = loadSheetFixture('brenna');
        await render(<StatsTab sheet={brenna} />);

        expect(texts(screen.getByTestId('skill-legend'))).toEqual([
            'None',
            'Half',
            'Proficient',
            'Expertise',
        ]);

        expect(screen.queryByTestId('skills-note')).toBeNull();

        const overriddenSave = {
            ...brenna,
            saving_throws: brenna.saving_throws.map((save, index) =>
                index === 0 ? { ...save, bonus: { value: 5, calculated: 0, override: 5 } } : save,
            ),
        };
        await render(<StatsTab sheet={overriddenSave} />);

        const strengthSave = within(blocksByTitle()['Saving throws']).getByRole('button', {
            name: 'Strength +5, not proficient, set by you',
        });

        expect(within(strengthSave).getByTestId('override-badge', hidden)).toBeOnTheScreen();

        expect(texts(screen.getByTestId('skill-legend'))).toEqual([
            'None',
            'Half',
            'Proficient',
            'Expertise',
            'Set by you',
        ]);
    });

    it("shows Thorn's skills note, half ranks and tool proficiencies", async () => {
        const thorn = loadSheetFixture('thorn');
        await render(<StatsTab sheet={thorn} />);

        expect(
            screen.getByRole('button', { name: 'Acrobatics +3, half proficient' }),
        ).toBeOnTheScreen();

        const note = screen.getByTestId('skills-note');

        expect(note).toHaveTextContent(thorn.skills_note!);

        expect(note).toHaveStyle({ color: colors.dim, fontSize: 11.5 });

        expect(screen.getByText("Smith's tools, brewer's supplies")).toBeOnTheScreen();
    });

    it("shows Vesper's expertise skills and ranked tool proficiencies", async () => {
        await render(<StatsTab sheet={loadSheetFixture('vesper')} />);

        expect(
            screen.getByRole('button', { name: 'Investigation +9, expertise' }),
        ).toBeOnTheScreen();

        expect(screen.getByText("Thieves' tools (expertise), tinker's tools")).toBeOnTheScreen();
    });

    it('shows dashes for unset values and None for empty proficiencies on a sparse sheet', async () => {
        await render(<StatsTab sheet={sparseSheet()} />);
        const blocks = blocksByTitle();

        expect(within(blocks.Abilities).getByText('Proficiency +2')).toBeOnTheScreen();

        expect(within(blocks.Abilities).getAllByTestId('ability-tile')[0]).toHaveAccessibleName(
            'Strength not set',
        );

        expect(
            within(blocks['Saving throws']).getByRole('button', {
                name: 'Strength not set, not proficient',
            }),
        ).toBeOnTheScreen();

        expect(
            within(blocks.Skills).getByRole('button', {
                name: 'Acrobatics not set, not proficient',
            }),
        ).toBeOnTheScreen();

        expect(
            within(blocks['Passive scores']).getAllByTestId('number-tile')[0],
        ).toHaveAccessibleName('Perception not set');

        const profs = within(blocks['Proficiencies and languages'])
            .getAllByTestId('labeled-value')
            .map(texts);

        expect(profs).toEqual([
            ['Armor', 'None'],
            ['Weapons', 'None'],
            ['Tools', 'None'],
            ['Languages', 'None'],
        ]);
    });

    it('renders the five Stats headings under the character name when switching to Stats in the shell', async () => {
        const client = createTestQueryClient();
        client.setDefaultOptions({
            queries: { ...client.getDefaultOptions().queries, staleTime: Infinity, gcTime: 0 },
        });
        client.setQueryData(characterSheetQueryKey('alarra'), loadSheetFixture('alarra'));
        try {
            await renderWithQuery(<CharacterSheetScreen id="alarra" />, client);

            await fireEvent.press(screen.getByTestId('sheet-tab-stats'));

            const headings = screen
                .getAllByRole('heading')
                .map(({ props }) => [props.children, props['aria-level']]);

            expect(headings).toEqual([
                ['Alarra Vane', 1],
                ['Abilities', 2],
                ['Saving throws', 2],
                ['Skills', 2],
                ['Passive scores', 2],
                ['Proficiencies and languages', 2],
            ]);
        } finally {
            client.clear();
        }
    });
});
