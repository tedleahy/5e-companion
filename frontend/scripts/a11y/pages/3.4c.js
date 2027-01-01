const brenna = require('../../../../contracts/character-sheet/brenna.json');
const vesper = require('../../../../contracts/character-sheet/vesper.json');
const examples = require('../../../../contracts/character-sheet/writes/rest.json');
const { ALL_WIDTHS, NARROWEST } = require('../widths');

const previewOf = (name) => examples.find((example) => example.name === name).preview;
const SHORT = previewOf("a short rest can spend from both of Vesper's pools");
const SPLIT = previewOf('the default split restores the largest dice first');
const EXHAUSTED = previewOf('an exhausted character is asked about food and drink');

/** In the open pad, because the sheet has a Rest button and tabs of its own. */
const inPad = (selector) => `:is(dialog, [role="dialog"]) ${selector}`;
const OPEN_REST = {
    selector: '[data-plate-control="rest"]',
    waitFor: inPad('[role="tablist"][aria-label="Rest length"]'),
};
const LONG_REST = {
    selector: inPad('[role="tablist"][aria-label="Rest length"] > :last-child'),
    shows: '8 hours',
};
const ONE_MORE = { selector: inPad('[aria-label="One more"]'), shows: 'Roll or enter 1 hit die' };

/** Answers the sheet, and every preview with the same one. */
const answering = (sheet, preview) => (url) => ({
    status: 200,
    body: url.pathname.endsWith('/rest/preview') ? preview : sheet,
});

/** Answers the sheet, but fails every preview. */
const failing = ({ pathname }) =>
    pathname.endsWith('/rest/preview')
        ? { status: 500, body: { error: { code: 'error', message: 'Failed' } } }
        : { status: 200, body: brenna };

/** Rest open from the plate, checking only the pad. */
const openRest = (name, sheet, reply, clicks, page) => ({
    name: `rest ${name}`,
    route: `/characters/${sheet.id}`,
    shows: 'Resources',
    reply,
    click: [OPEN_REST, ...clicks],
    fits: true,
    ...page,
});

// Tall enough for the longest of these without scrolling.
const HEIGHT = 1300;
const ON_A_PHONE = {
    widths: [360, 390],
    pinned: {
        height: HEIGHT,
        selector: 'dialog',
        waitFor: '[data-testid="pushed-screen"] [role="tab"]',
    },
};
const IN_THE_SIDE_PANEL = {
    widths: ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet),
    pinned: {
        height: HEIGHT,
        selector: '[role="dialog"]',
        waitFor: '[role="dialog"] [role="tab"]',
    },
};

module.exports = [
    ['on a phone', ON_A_PHONE],
    ['in the side panel', IN_THE_SIDE_PANEL],
].flatMap(([place, page]) => {
    const exhausted = { ...brenna, exhaustion_level: 2 };
    return [
        openRest(`${place}, with two pools`, vesper, answering(vesper, SHORT), [ONE_MORE], page),
        openRest(`${place}, with a split`, vesper, answering(vesper, SPLIT), [LONG_REST], page),
        openRest(
            `${place}, while exhausted`,
            exhausted,
            answering(exhausted, EXHAUSTED),
            [LONG_REST],
            page,
        ),
        openRest(
            `${place}, after a failed preview`,
            brenna,
            failing,
            // The app tries twice more by itself before it says so.
            [{ ...ONE_MORE, waitFor: inPad('[role="alert"]') }],
            page,
        ),
    ];
});
