const brenna = require('../../../../contracts/character-sheet/brenna.json');
const { ALL_WIDTHS, NARROWEST } = require('../widths');

const DIALOG = ':is(dialog, [role="dialog"])';
const OPEN_STATUS = {
    selector: '[data-plate-control="condition"]',
    waitFor: `${DIALOG} [role="group"][aria-label="Conditions"]`,
};
const OPEN_CUSTOM = {
    selector: '[aria-label="Custom condition"]',
    waitFor: '[aria-label="Add condition"] [role="radiogroup"]',
};
const CHOOSE_ROUNDS = {
    selector: '[aria-label="Add condition"] [role="radio"]:nth-child(2)',
    waitFor: '[aria-label="Add condition"] [aria-label="One round more"]',
};

/** Add condition open from Status with the rounds showing, checking only that. */
const addCondition = (place, page) => ({
    name: `add condition ${place}`,
    route: '/characters/brenna',
    shows: 'Pact magic',
    reply: () => ({ status: 200, body: brenna }),
    click: [OPEN_STATUS, OPEN_CUSTOM, CHOOSE_ROUNDS],
    fits: true,
    ...page,
});

module.exports = [
    addCondition('on a phone', {
        widths: [360, 390],
        pinned: {
            height: 812,
            selector: 'dialog[aria-label="Add condition"]',
            waitFor: '[data-testid="pushed-screen"]',
        },
    }),
    addCondition('in the side panel', {
        widths: ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet),
        pinned: {
            height: 900,
            selector: '[role="dialog"][aria-label="Add condition"]',
            waitFor: '[role="dialog"][aria-label="Add condition"] [data-testid="surface-body"]',
        },
    }),
];
