const alarra = require('../../../../contracts/character-sheet/alarra.json');
const brenna = require('../../../../contracts/character-sheet/brenna.json');
const thorn = require('../../../../contracts/character-sheet/thorn.json');

/** The narrowest window for each wide layout, where the columns are tightest, in points. */
const NARROWEST = [720, 1024, 1280];

/** A Cleric with Magic initiate: two casting cards, and Change in the half-width one. */
const twoCastingCards = {
    ...alarra,
    spellcasting: [...alarra.spellcasting, { ...brenna.spellcasting[1], resource_ids: [] }],
};

module.exports = [
    {
        name: 'sheet slot grid and spells at their narrowest',
        route: '/characters/alarra?tab=spells',
        shows: '11 of 11 prepared',
        reply: () => ({ status: 200, body: alarra }),
        widths: NARROWEST,
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet casting cards side by side',
        route: '/characters/alarra?tab=spells',
        shows: 'Magic initiate',
        reply: () => ({ status: 200, body: twoCastingCards }),
        widths: [1024, 1280, 1440],
        reuseAcrossWidths: true,
    },
    {
        // Eight hit dice are the longest row of pips.
        name: 'sheet play with eight pips at its narrowest',
        route: '/characters/thorn',
        shows: 'Warhammer',
        reply: () => ({ status: 200, body: thorn }),
        widths: NARROWEST,
        reuseAcrossWidths: true,
    },
];
