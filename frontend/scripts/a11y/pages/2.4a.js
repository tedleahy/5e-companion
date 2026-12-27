const alarra = require('../../../../contracts/character-sheet/alarra.json');
const brenna = require('../../../../contracts/character-sheet/brenna.json');
const thorn = require('../../../../contracts/character-sheet/thorn.json');

/** The narrowest window for each wide layout, where the columns are tightest, in points. */
const NARROWEST = [720, 1024, 1280];

/**
 * A Cleric with Magic initiate: two casting cards, one with Change and one with a use to spend. They
 * stack at 720.
 */
const twoCastingCards = {
    ...alarra,
    spellcasting: [...alarra.spellcasting, brenna.spellcasting[1]],
    resources: [
        ...alarra.resources,
        ...brenna.resources.filter(({ id }) => id === 'brenna-res-magic-initiate'),
    ],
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
        name: 'sheet two casting cards, one preparing',
        route: '/characters/alarra?tab=spells',
        shows: 'Magic initiate',
        reply: () => ({ status: 200, body: twoCastingCards }),
        widths: NARROWEST,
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
