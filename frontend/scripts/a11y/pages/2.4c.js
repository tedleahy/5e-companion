const brenna = require('../../../../contracts/character-sheet/brenna.json');
const thorn = require('../../../../contracts/character-sheet/thorn.json');
const { NARROWEST_WIDTHS } = require('../widths');

/**
 * The sheet's plate and strip, only while the plate is the compact row. Every taller plate has a hit
 * point meter.
 */
const COMPACT_HEADER =
    '[data-testid="sheet-header"]:has([data-testid="sheet-plate-wide"])' +
    ':not(:has([data-testid="vitals-segment"]))';

// The library draws the compact row in the middle of a page, where the window's edge can't cut off a
// hit area. A sheet has it at the top, in a window under 480 points tall.
module.exports = [
    // Brenna's concentration mark is in the slot that holds Thorn's Condition button.
    ['brenna', brenna, 'Pact magic'],
    ['thorn', thorn, 'Warhammer'],
].map(([id, body, shows]) => ({
    name: `sheet compact wide plate ${id}`,
    route: `/characters/${id}`,
    shows,
    reply: () => ({ status: 200, body }),
    // 844 by 390 is a phone held sideways.
    widths: [...NARROWEST_WIDTHS, 844],
    pinned: { height: 390, selector: COMPACT_HEADER },
    fits: true,
    reuseAcrossWidths: true,
}));
