const alarra = require('../../../../contracts/character-sheet/alarra.json');
const brenna = require('../../../../contracts/character-sheet/brenna.json');
const { ALL_WIDTHS, NARROWEST_WIDTHS } = require('../widths');

const failed = { status: 500, body: { error: { code: 'server_error', message: 'Not saved' } } };

/** A sheet with a use spent from one counter, which didn't save. */
const failedCounter = (name, { sheet, tab, counter, shows, widths }) => {
    const page = {
        name,
        route: `/characters/${sheet.id}?tab=${tab}`,
        shows: sheet.name,
        reply: ({ pathname }) =>
            pathname.includes('/resources/') ? failed : { status: 200, body: sheet },
        click: { selector: `[aria-label="${counter}"]`, key: 'ArrowDown', shows },
    };
    return [
        { ...page, widths, height: 2000 },
        { ...page, widths: NARROWEST_WIDTHS, fits: true },
    ];
};

module.exports = [
    ...failedCounter("sheet play with a slot that didn't save", {
        sheet: brenna,
        tab: 'play',
        counter: 'Pact magic',
        shows: "That slot wasn't saved as spent.",
        widths: [390],
    }),
    // From 1024 the casting cards are half a column wide.
    ...failedCounter("sheet spells with a slot that didn't save", {
        sheet: brenna,
        tab: 'spells',
        counter: 'Two slots',
        shows: "That slot wasn't saved as spent.",
        widths: ALL_WIDTHS,
    }),
    ...failedCounter("sheet play with a leveled slot that didn't save", {
        sheet: alarra,
        tab: 'play',
        counter: '1st-level slots',
        shows: "That 1st-level slot wasn't saved as spent.",
        widths: [390],
    }),
];
