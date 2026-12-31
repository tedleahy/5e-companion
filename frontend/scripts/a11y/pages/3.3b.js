const brenna = require('../../../../contracts/character-sheet/brenna.json');
const { ALL_WIDTHS, NARROWEST } = require('../widths');

/** The money pad open on gold from Gear, checking only the pad. */
const openMoney = (name, page) => ({
    name: `money pad ${name}`,
    route: '/characters/brenna?tab=gear',
    shows: 'Platinum',
    reply: () => ({ status: 200, body: brenna }),
    click: { selector: '[data-testid="coin-gold"]', waitFor: '[role="radiogroup"]' },
    fits: true,
    ...page,
});

module.exports = [
    openMoney('on a phone', {
        widths: [360, 390],
        pinned: {
            height: 812,
            selector: 'dialog',
            waitFor: '[data-testid="pushed-screen"] [role="radiogroup"]',
        },
    }),
    openMoney('in the side panel', {
        widths: ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet),
        pinned: {
            height: 900,
            selector: '[role="dialog"]',
            waitFor: '[role="dialog"] [role="radiogroup"]',
        },
    }),
];
