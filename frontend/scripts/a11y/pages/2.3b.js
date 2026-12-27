const brenna = require('../../../../contracts/character-sheet/brenna.json');
const thorn = require('../../../../contracts/character-sheet/thorn.json');
const { NARROWEST, NARROWEST_WIDTHS } = require('../widths');

const warnedSheet = {
    ...brenna,
    warnings: [
        {
            code: 'resource_over_maximum',
            lead: 'Three slots marked spent on a two-slot table.',
            detail: 'Set it to the maximum of 2.',
            target_id: brenna.resources[0].id,
        },
        {
            code: 'unresolved_reference',
            lead: 'Hunger of Hadar is no longer in your sources.',
            detail: 'The saved spell stays on the sheet.',
            target_id: brenna.spells[0].paths[0].id,
        },
    ],
};

module.exports = [
    ...[
        ['stats', 'Saving throws', [NARROWEST.tablet, NARROWEST.tabletLandscape]],
        ['spells', 'Cantrips', NARROWEST_WIDTHS],
        ['gear', 'Prayer book', NARROWEST_WIDTHS],
        ['character', 'About Brenna', NARROWEST_WIDTHS],
    ].map(([tab, shows, widths]) => ({
        name: `sheet ${tab} column at its narrowest`,
        route: `/characters/brenna?tab=${tab}`,
        shows,
        reply: () => ({ status: 200, body: brenna }),
        widths,
        reuseAcrossWidths: true,
    })),
    {
        // Stats has no tab here, so this text can only be in its permanent column.
        name: 'sheet permanent stats column',
        route: '/characters/thorn',
        shows: 'Remarkable athlete',
        reply: () => ({ status: 200, body: thorn }),
        widths: [NARROWEST.desktop, 1440, 1920],
        reuseAcrossWidths: true,
    },
    {
        name: 'sheet with warnings',
        route: '/characters/brenna',
        shows: 'Hunger of Hadar is no longer in your sources.',
        reply: () => ({ status: 200, body: warnedSheet }),
        widths: [390, NARROWEST.tablet, 1440],
        reuseAcrossWidths: true,
    },
];
