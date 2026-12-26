const brenna = require('../../../../contracts/character-sheet/brenna.json');
const thorn = require('../../../../contracts/character-sheet/thorn.json');

/** The narrowest window for each wide layout, where the columns are tightest, in points. */
const NARROWEST = { tablet: 720, tabletLandscape: 1024, desktop: 1280 };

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
        ['spells', 'Cantrips', Object.values(NARROWEST)],
        ['gear', 'Prayer book', Object.values(NARROWEST)],
        ['character', 'About Brenna', Object.values(NARROWEST)],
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
    {
        name: 'sheet strips',
        route: '/component-library?section=SheetStrip',
        shows: 'SheetStrip',
        widths: [390, ...Object.values(NARROWEST)],
        reuseAcrossWidths: true,
    },
];
