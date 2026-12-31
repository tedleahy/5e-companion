const brenna = require('../../../../contracts/character-sheet/brenna.json');
const { ALL_WIDTHS, NARROWEST } = require('../widths');

const OPEN_GOLD = { selector: '[data-testid="coin-gold"]', waitFor: '[role="radiogroup"]' };
/** Only the first tap on `1 more` changes the note's words. */
const ADD_ONE = { selector: '[aria-label="1 more"]', shows: 'becomes' };
const SPEND = 'div:has(> [aria-label="1 more"]) ~ button';

/** Answers the sheet as usual, but fails a change to the money after a while. */
async function failToSave({ pathname }) {
    if (!pathname.endsWith('/money')) return { status: 200, body: brenna };
    await new Promise((resolve) => setTimeout(resolve, SAVING_TIME));
    return { status: 500, body: { error: { code: 'error', message: 'Failed' } } };
}

/** Long enough to close the pad before the reply, in milliseconds. */
const SAVING_TIME = 1500;

/** The money pad open on gold from Gear, checking only the pad. */
const openMoney = (name, page) => ({
    name: `money pad ${name}`,
    route: '/characters/brenna?tab=gear',
    shows: 'Platinum',
    reply: () => ({ status: 200, body: brenna }),
    click: OPEN_GOLD,
    fits: true,
    ...page,
});

const ON_A_PHONE = {
    widths: [360, 390],
    pinned: {
        height: 812,
        selector: 'dialog',
        waitFor: '[data-testid="pushed-screen"] [role="radiogroup"]',
    },
};
const IN_THE_SIDE_PANEL = {
    widths: ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet),
    pinned: {
        height: 900,
        selector: '[role="dialog"]',
        waitFor: '[role="dialog"] [role="radiogroup"]',
    },
};

module.exports = [
    ...[
        ['on a phone', ON_A_PHONE],
        ['in the side panel', IN_THE_SIDE_PANEL],
    ].flatMap(([place, page]) => [
        openMoney(place, page),
        openMoney(`${place}, with too much to spend`, {
            ...page,
            click: [
                { ...OPEN_GOLD, selector: '[data-testid="coin-electrum"]' },
                { ...ADD_ONE, shows: 'Only 0 electrum to spend.' },
            ],
        }),
        openMoney(`${place}, after a failed save`, {
            ...page,
            reply: failToSave,
            click: [OPEN_GOLD, ADD_ONE, { selector: SPEND, waitFor: '[role="alert"]' }],
        }),
    ]),
    openMoney('closed before its save failed', {
        reply: failToSave,
        widths: [360, NARROWEST.tablet, 1440],
        click: [
            OPEN_GOLD,
            ADD_ONE,
            { selector: SPEND, shows: 'Saving' },
            {
                selector:
                    ':is(dialog, [role="dialog"]) :is([aria-label="Back"], [aria-label="Close"])',
                waitFor: 'body:not(:has(dialog, [role="dialog"])) [role="alert"]',
            },
        ],
    }),
];
