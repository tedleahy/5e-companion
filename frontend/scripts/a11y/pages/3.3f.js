const brenna = require('../../../../contracts/character-sheet/brenna.json');
const { ALL_WIDTHS, NARROWEST } = require('../widths');

const effect = (id, kind, rounds = null, source = 'player', source_name = null) => ({
    id,
    source,
    source_name,
    ends: { kind, rounds },
});
const condition = (key, name, effects) => ({ key, name, instances: effects.length, effects });

/** The player's Poisoned, by itself. */
const ONE = [condition('poisoned', 'Poisoned', [effect('own', 'rounds', 2)])];
/** Frame 69, with a name as long as a custom one is likely to be, and the automatic Unconscious. */
const SEVERAL = [
    condition('poisoned', 'Poisoned', [
        effect('own', 'rounds', 12),
        effect('spider', 'long_rest', null, 'other', 'Giant spider'),
    ]),
    condition('91', 'Marked by the ogre chieftain', [effect('marked', 'any_rest')]),
    condition('unconscious', 'Unconscious', [effect('zero', 'automatic', null, 'zero_hit_points')]),
];

const OPEN_STATUS = {
    selector: '[data-plate-control="condition"]',
    waitFor: ':is(dialog, [role="dialog"]) [role="group"][aria-label="Conditions"]',
};
const OPEN_ROW = {
    selector:
        ':is(dialog, [role="dialog"]) [data-testid="condition-effect"] [aria-expanded="false"]',
    waitFor: '[role="radiogroup"]',
};

/** Status open from Condition, checking only the pad. */
const openStatus = (name, sheet, page) => ({
    name: `status ${name}`,
    route: '/characters/brenna',
    shows: 'Pact magic',
    reply: () => ({ status: 200, body: { ...brenna, ...sheet } }),
    click: OPEN_STATUS,
    fits: true,
    ...page,
});

const ON_A_PHONE = {
    widths: [360, 390],
    pinned: {
        // Tall enough for the longest of these without scrolling.
        height: 1300,
        selector: 'dialog',
        waitFor: '[data-testid="bottom-sheet"] [data-testid="condition-blinded"]',
    },
};
const IN_THE_SIDE_PANEL = {
    widths: ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet),
    pinned: {
        height: 1300,
        selector: '[role="dialog"]',
        waitFor: '[role="dialog"] [data-testid="condition-blinded"]',
    },
};

module.exports = [
    ['on a phone', ON_A_PHONE],
    ['in the side panel', IN_THE_SIDE_PANEL],
].flatMap(([place, page]) => [
    openStatus(`${place}, while concentrating`, { conditions: [], exhaustion_level: 6 }, page),
    openStatus(`${place}, with one condition`, { conditions: ONE, inspiration: false }, page),
    openStatus(
        `${place}, with several`,
        { conditions: SEVERAL },
        {
            ...page,
            click: [OPEN_STATUS, OPEN_ROW],
        },
    ),
]);
