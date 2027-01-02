const brenna = require('../../../../contracts/character-sheet/brenna.json');
const thorn = require('../../../../contracts/character-sheet/thorn.json');
const examples = require('../../../../contracts/character-sheet/writes/rest.json');
const { ALL_WIDTHS, NARROWEST } = require('../widths');

const previewOf = (name) => examples.find((example) => example.name === name).preview;
const TWO_DICE = previewOf('a staged roll of 6 and 5 heals to the maximum');
const FIVE_DICE = previewOf('five dice are entered as one total');

const inPad = (selector) => `:is(dialog, [role="dialog"])[aria-label="Rest"] ${selector}`;
const inRoll = (selector) =>
    `:is(dialog, [role="dialog"])[aria-label="Spend hit dice"] ${selector}`;
/** Presses that choose dice, until there's a preview that says how big they are. */
const chooseDice = (count) =>
    Array.from({ length: count }, (_, index) => ({
        selector: inPad('[aria-label="One more"]'),
        ...(index === count - 1 && { waitFor: I_ROLLED }),
    }));
const I_ROLLED = inPad('[aria-label="I rolled"]');
/** A key under the dice, by its row and column from 1. */
const pressKey = (row, column, shows) => ({
    selector: inRoll(`[role="group"] > :nth-child(${row}) > :nth-child(${column})`),
    shows,
});

/** A roll for some of a character's hit dice, from the plate on. */
const openRoll = (name, sheet, preview, count, clicks, page) => ({
    name,
    route: `/characters/${sheet.id}`,
    shows: 'Resources',
    reply: (url) => ({
        status: 200,
        body: url.pathname.endsWith('/rest/preview') ? preview : sheet,
    }),
    click: [
        {
            selector: '[data-plate-control="rest"]',
            waitFor: inPad('[role="tablist"][aria-label="Rest length"]'),
        },
        ...chooseDice(count),
        { selector: I_ROLLED, waitFor: inRoll('[role="button"]') },
        ...clicks,
    ],
    fits: true,
    ...page,
});

/** Where a pad is, checking only the pad. */
const places = (title) => [
    [
        'on a phone',
        {
            widths: [360, 390],
            pinned: {
                height: 1300,
                selector: `dialog[aria-label="${title}"]`,
                waitFor: '[role="button"]',
            },
        },
    ],
    [
        'in the side panel',
        {
            widths: ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet),
            pinned: {
                height: 1300,
                selector: `[role="dialog"][aria-label="${title}"]`,
                waitFor: '[role="button"]',
            },
        },
    ],
];

const FIVE = pressKey(2, 1, '5 + ? + 4');
const SIX = pressKey(2, 2, 'Use this roll');
const ACCEPT = { selector: inRoll('[role="group"] ~ [role="button"]'), shows: 'Rolled 5 and 6' };

module.exports = [
    ...places('Spend hit dice').flatMap(([place, page]) => [
        openRoll(`roll half entered ${place}`, brenna, TWO_DICE, 2, [FIVE], page),
        openRoll(`roll with every die ${place}`, brenna, TWO_DICE, 2, [FIVE, SIX], page),
        openRoll(
            `roll with one total ${place}`,
            thorn,
            FIVE_DICE,
            5,
            [pressKey(3, 3, 'Use this roll')],
            page,
        ),
    ]),
    ...places('Rest').map(([place, page]) =>
        openRoll(
            `rest with an accepted roll ${place}`,
            brenna,
            TWO_DICE,
            2,
            [FIVE, SIX, ACCEPT],
            page,
        ),
    ),
];
