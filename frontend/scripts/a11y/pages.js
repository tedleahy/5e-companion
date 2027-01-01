const { readdirSync } = require('node:fs');
const path = require('node:path');
const alarra = require('../../../contracts/character-sheet/alarra.json');
const brenna = require('../../../contracts/character-sheet/brenna.json');
const thorn = require('../../../contracts/character-sheet/thorn.json');
const vesper = require('../../../contracts/character-sheet/vesper.json');
const { ALL_WIDTHS, WIDTHS } = require('./widths');

/** Frame 62. Kethra has no training, so saves and skills use the ability modifiers. */
const scores = { str: 16, dex: 12, con: 14, int: 8, wis: 10, cha: 14 };
const modifiers = { str: 3, dex: 1, con: 2, int: -1, wis: 0, cha: 2 };
const bonus = (ability) => ({
    value: modifiers[ability],
    calculated: modifiers[ability],
    override: null,
});

const sparseSheet = {
    ...thorn,
    id: 'kethra',
    name: 'Kethra Ironsong',
    ancestry: { race_name: 'Dwarf', subrace_name: 'Hill dwarf' },
    classes: [{ id: 'cls-1', name: 'Paladin', level: 3, subclass_name: 'Oath of devotion' }],
    total_level: 3,
    proficiency_bonus: 2,
    hit_points: { current: 28, maximum: 28, temporary: 0 },
    armor_class: { value: 18, calculated: 11, override: 18 },
    initiative: bonus('dex'),
    speed: { value: null, calculated: null, override: null },
    abilities: thorn.abilities.map(({ ability }) => ({
        ability,
        score: scores[ability],
        modifier: modifiers[ability],
    })),
    saving_throws: thorn.saving_throws.map(({ ability }) => ({
        ability,
        proficient: false,
        bonus: bonus(ability),
    })),
    skills: thorn.skills.map((skill) => ({
        ...skill,
        rank: null,
        rank_overridden: false,
        bonus: bonus(skill.ability),
    })),
    skills_note: null,
    passives: { perception: 10, investigation: 9, insight: 10 },
    proficiencies: [],
    languages: [],
    resources: [
        {
            id: 'res-1',
            kind: 'other',
            name: 'Lay on hands',
            current: 15,
            maximum: 15,
            unlimited: false,
            reset_on: 'long_rest',
            slot_level: null,
            summary: null,
        },
    ],
    attacks: [],
    actions: thorn.actions.filter(({ kind }) => kind === 'common_actions'),
    warnings: [],
};

/** Kethra's Character tab: a level-up in progress, and no features, profile or notes. */
const levelingUpSheet = {
    ...sparseSheet,
    alignment: null,
    feature_groups: [],
    profile: Object.fromEntries(Object.keys(thorn.profile).map((field) => [field, null])),
    notes: null,
    level_up_draft: { id: 'draft-1', to_level: 4, completed_choices: 3, total_choices: 5 },
};

/** The widths where Stats is a tab. Desktop always shows it, so there's nothing to click. */
const STATS_TAB_WIDTHS = [390, 820, 1180];
/**
 * Phone, tablet and desktop cover every distinct layout/padding branch on simple status screens:
 * tablet (`820`) tests `PlateFrame`'s tablet padding, `wideMessage` (28px), and the character
 * list's portrait bottom padding; desktop (`1440`) tests `PlateFrame`'s desktop padding,
 * `desktopMessage` (34px), and `wideList`. `tabletLandscape` (`1180`) has no distinct status style.
 */
const STATUS_WIDTHS = [390, 820, 1440];

const CHARACTERS = [
    {
        id: '1',
        name: 'Vesper Quill',
        ancestry: { race_name: 'Gnome', subrace_name: 'Rock gnome' },
        classes: [
            { name: 'Wizard', level: 5, subclass_name: 'Divination' },
            { name: 'Rogue', level: 2, subclass_name: null },
        ],
        total_level: 7,
        hit_points: { current: 12, maximum: 26, temporary: 5 },
    },
    {
        id: '2',
        name: 'Bartholomew Thistlewood of the Seven Silver Rivers and the Ashgrove Beyond',
        ancestry: { race_name: 'Human', subrace_name: null },
        classes: [{ name: 'Fighter', level: 8, subclass_name: 'Champion' }],
        total_level: 8,
        hit_points: { current: 68, maximum: 72, temporary: 0 },
    },
    {
        id: '3',
        name: 'Corwin Pell',
        ancestry: { race_name: null, subrace_name: null },
        classes: [],
        total_level: 0,
        hit_points: { current: null, maximum: null, temporary: 0 },
    },
];

const DRAFTS = [
    {
        id: '10',
        kind: 'level_up',
        character_id: '4',
        character_name: 'Kethra Ironsong',
        from_level: 3,
        to_level: 4,
        completed_choices: 3,
        total_choices: 5,
        next_step: 'ability_score_or_feat',
    },
    {
        id: '11',
        kind: 'creation',
        name: 'Nyra Ashfall',
        completed_choices: 2,
        total_choices: 5,
        next_step: 'choose_class',
    },
];

/** Answers with the whole list, or with only the drafts for any search. */
function listReply(url) {
    const characters = url.searchParams.has('q') ? [] : CHARACTERS;
    return { status: 200, body: { characters, drafts: DRAFTS } };
}

/** Answers every request with an error, in the API's shape. */
function errorReply(status) {
    return () => ({ status, body: { error: { code: 'error', message: 'Failed' } } });
}

/**
 * The pages `npm run check:a11y` checks. Add one for every new route, tab and state.
 *
 * - `name`: what the output calls the page.
 * - `route`: the app route to open.
 * - `shows`: text the page has to show before the checks run, so a blank page or the wrong state
 *   fails instead of passing with nothing on it.
 * - `reply`: answers an API request, given its `URL`, with `{ status, body }`, or with null to
 *   leave it loading. Leave this out on a page that calls no API.
 * - `widths`: the window widths to check instead of `WIDTHS`, for a state that only some layouts
 *   have or that's tightest at another width.
 * - `unset`: a setting to open the page without, such as `EXPO_PUBLIC_API_TOKEN`.
 * - `height`: how tall the window starts, in points, instead of 900. A phone's plate shrinks when typing
 *   scrolls the page, then grows back at any moment as the window grows. Starting tall avoids both.
 * - `type`: types `text` into the field whose `aria-label` is `into`, then waits for `shows`.
 * - `click`: clicks `selector`, or focuses it and presses `key` when there is one, then waits for `waitFor`
 *   (a CSS selector) or `shows` (text).
 * - `scroll`: scrolls `selector` to `y` (optionally appending a `fillHeight`-tall hidden spacer in
 *   `fillSelector` when the page is too short to scroll), waits for `waitFor`, and skips
 *   `growToFit`. Use a page with no controls in what scrolls. One that's scrolled out of view fails,
 *   although a person could scroll to it.
 * - `pinned`: keeps the window `height` points tall instead of growing it, and checks only what's
 *   inside the element that `selector` finds, `fits` included. Use it for a header whose layout only
 *   short windows have. `waitFor` matches something in it that only that layout shows, and the run
 *   fails if it isn't visible. The whole element has to be in view.
 * - `fits`: also reports a page or column that scrolls sideways and content that sticks out of its
 *   control. Runs before the window grows, so a scrollbar still takes its width.
 * - `reuseAcrossWidths`: opt-in for pages verified to derive every layout detail reactively from
 *   `useBreakpoint()` / `useWindowDimensions()`, so the checker loads the SPA once and resizes
 *   across widths instead of cold-reloading per width. Ignored when `click`, `type`, `scroll` or
 *   `unset` is present.
 *
 * `click` can also be a list, for a state that takes several clicks. Each waits before the next.
 */
const PAGES = [
    { name: 'list', route: '/', shows: 'Corwin Pell', reply: listReply, reuseAcrossWidths: true },
    {
        name: 'no results',
        route: '/',
        shows: 'Corwin Pell',
        reply: listReply,
        type: { into: 'Find a character', text: 'Mudge', shows: 'No characters match “Mudge”' },
    },
    {
        name: 'empty',
        route: '/',
        shows: 'No characters yet',
        reply: () => ({ status: 200, body: { characters: [], drafts: [] } }),
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: 'loading',
        route: '/',
        shows: 'Loading characters…',
        reply: () => null,
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: 'signed out',
        route: '/',
        shows: 'Not signed in',
        reply: errorReply(401),
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: "couldn't load",
        route: '/',
        shows: "Couldn't load your characters",
        reply: errorReply(500),
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet',
        route: '/characters/brenna',
        shows: 'Pact magic',
        reply: () => ({ status: 200, body: brenna }),
        reuseAcrossWidths: true,
    },
    ...['stats', 'spells', 'gear', 'character'].map((tab) => {
        const label = tab[0].toUpperCase() + tab.slice(1);
        return {
            name: `sheet ${tab} tab`,
            route: '/characters/brenna',
            shows: 'Brenna Duskhollow',
            reply: () => ({ status: 200, body: brenna }),
            click: {
                selector: `[data-testid="sheet-tab-${tab}"]`,
                waitFor: `[role="tabpanel"][aria-label="${label}"]`,
            },
            widths: tab === 'stats' ? STATS_TAB_WIDTHS : WIDTHS,
        };
    }),
    {
        name: 'sheet compact',
        route: '/characters/brenna',
        shows: 'Brenna Duskhollow',
        reply: () => ({
            status: 200,
            body: { ...brenna, resources: [], attacks: [], actions: [] },
        }),
        scroll: {
            selector: '[data-testid="sheet-scroll"]',
            y: 120,
            fillSelector: '[role="tabpanel"]',
            fillHeight: 1600,
            waitFor: '[data-testid="sheet-plate-compact"]',
        },
        // Only a phone's plate shrinks.
        widths: [390],
    },
    {
        name: 'sheet with spell slots',
        route: '/characters/alarra',
        shows: 'Spell slots',
        reply: () => ({ status: 200, body: alarra }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet with two classes',
        route: '/characters/vesper',
        shows: 'Rogue hit dice',
        reply: () => ({ status: 200, body: vesper }),
        reuseAcrossWidths: true,
    },
    {
        // Eight hit dice are the longest row of pips.
        name: 'sheet without spells',
        route: '/characters/thorn',
        shows: 'Warhammer',
        reply: () => ({ status: 200, body: thorn }),
        widths: ALL_WIDTHS,
        fits: true,
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet spells preparing',
        route: '/characters/alarra?tab=spells',
        shows: '11 of 11 prepared',
        reply: () => ({ status: 200, body: alarra }),
        widths: ALL_WIDTHS,
        fits: true,
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet spells multiclass',
        route: '/characters/vesper?tab=spells',
        shows: '8 of 8 prepared',
        reply: () => ({ status: 200, body: vesper }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet spells no results',
        route: '/characters/brenna?tab=spells',
        shows: 'Pact magic',
        reply: () => ({ status: 200, body: brenna }),
        type: { into: 'Find a spell', text: 'zzz', shows: 'No spells match “zzz”' },
    },
    ...[
        ['alarra', alarra, "Healer's kit"],
        ['thorn', thorn, "Smith's tools"],
        ['vesper', vesper, 'Crossbow bolt'],
    ].map(([id, body, shows]) => ({
        name: `sheet gear ${id}`,
        route: `/characters/${id}?tab=gear`,
        shows,
        reply: () => ({ status: 200, body }),
        reuseAcrossWidths: true,
    })),
    {
        name: 'sheet gear no results',
        route: '/characters/brenna?tab=gear',
        shows: 'Prayer book',
        reply: () => ({ status: 200, body: brenna }),
        type: { into: 'Find an item', text: 'zzz', shows: 'No items match “zzz”' },
    },
    {
        name: 'sheet gear without items',
        route: '/characters/brenna?tab=gear',
        // The hint starts with Tap or Click, depending on the width.
        shows: 'to change',
        reply: () => ({ status: 200, body: { ...brenna, items: [] } }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet character with the note open',
        route: '/characters/brenna?tab=character',
        shows: 'Show all',
        reply: () => ({ status: 200, body: brenna }),
        click: {
            selector: '[role="tabpanel"] [aria-expanded="false"]',
            waitFor: '[role="tabpanel"] [aria-expanded="true"]',
        },
    },
    {
        name: 'sheet character with a short note',
        route: '/characters/alarra?tab=character',
        shows: 'About Alarra',
        reply: () => ({ status: 200, body: alarra }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet character with two classes',
        route: '/characters/vesper?tab=character',
        shows: 'Wizard 5 / Rogue 2',
        reply: () => ({ status: 200, body: vesper }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet character without notes',
        route: '/characters/thorn?tab=character',
        shows: 'About Thorn',
        reply: () => ({ status: 200, body: thorn }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet character leveling up',
        route: '/characters/kethra?tab=character',
        shows: 'Level 3 to 4, three of five choices made.',
        reply: () => ({ status: 200, body: levelingUpSheet }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet sparse',
        route: '/characters/kethra',
        shows: 'Lay on hands',
        reply: () => ({ status: 200, body: sparseSheet }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet stats with override',
        route: '/characters/alarra?tab=stats',
        shows: 'Set by you',
        reply: () => ({ status: 200, body: alarra }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet stats with note',
        route: '/characters/thorn?tab=stats',
        shows: 'Remarkable athlete',
        reply: () => ({ status: 200, body: thorn }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet stats with expertise',
        route: '/characters/vesper?tab=stats',
        shows: "Thieves' tools (expertise)",
        reply: () => ({ status: 200, body: vesper }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet stats sparse',
        route: '/characters/kethra?tab=stats',
        shows: 'Proficiencies and languages',
        reply: () => ({ status: 200, body: sparseSheet }),
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet loading',
        route: '/characters/brenna',
        shows: 'Loading character…',
        reply: () => null,
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: "sheet couldn't load",
        route: '/characters/brenna',
        shows: "Couldn't load this character",
        reply: errorReply(500),
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet not found',
        route: '/characters/999',
        shows: 'Character not found',
        reply: errorReply(404),
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet signed out',
        route: '/characters/brenna',
        shows: 'Not signed in',
        reply: errorReply(401),
        widths: STATUS_WIDTHS,
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet without settings',
        route: '/characters/brenna',
        shows: 'API settings missing',
        unset: 'EXPO_PUBLIC_API_TOKEN',
        widths: STATUS_WIDTHS,
    },
    ...readdirSync(path.join(__dirname, 'pages'))
        .filter((name) => name.endsWith('.js'))
        .sort()
        .flatMap((name) => require(`./pages/${name}`)),
];

module.exports = { WIDTHS, PAGES };
