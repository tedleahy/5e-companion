const brenna = require('../../../../contracts/character-sheet/brenna.json');
const { NARROWEST_WIDTHS } = require('../widths');

const failed = (status, code) => ({ status, body: { error: { code, message: 'Not saved' } } });
const isSave = ({ pathname }) => pathname.endsWith('/notes');

/** Brenna's sheet after another device changed the last line of her notes. */
const newer = {
    ...brenna,
    lock_version: brenna.lock_version + 1,
    notes: `${brenna.notes}\nThe map is signed.`,
};

/** Refuses a save as out of date. The next sheet it sends is the newer one, and then it starts over. */
function conflictReply() {
    let refused = false;
    return (url) => {
        const body = refused ? newer : brenna;
        refused = isSave(url);
        return refused ? failed(409, 'stale_version') : { status: 200, body };
    };
}

// Brenna's own note, folded and open, and a sheet with no note are among the pages in `pages.js`.
module.exports = [
    [
        "that didn't save",
        'Not saved. Your text is kept here.',
        (url) => (isSave(url) ? failed(500, 'server_error') : { status: 200, body: brenna }),
    ],
    ['changed on another device', 'Keep my draft', conflictReply()],
].flatMap(([name, shows, reply]) => {
    const page = {
        name: `sheet character with a note ${name}`,
        route: '/characters/brenna?tab=character',
        shows: 'Show all',
        reply,
        type: { into: 'Notes about Brenna', text: 'Ask Tamsin. ', shows },
    };
    return [
        { ...page, widths: [390], height: 2000 },
        { ...page, widths: NARROWEST_WIDTHS, fits: true },
    ];
});
