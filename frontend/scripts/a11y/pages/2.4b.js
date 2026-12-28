const vesper = require('../../../../contracts/character-sheet/vesper.json');
const { NARROWEST, NARROWEST_WIDTHS } = require('../widths');

/** A bonus the player set, as wide as two digits get. */
const overridden = ({ calculated }) => ({ value: 40, calculated, override: 40 });

/** Vesper with the longest content that Stats, Gear and Character have to fit in a narrow column. */
const crowdedSheet = {
    ...vesper,
    total_level: 8,
    classes: [
        ...vesper.classes,
        { ...vesper.classes[0], name: 'Ranger', level: 1, subclass_name: null },
    ],
    saving_throws: vesper.saving_throws.map((save) => ({ ...save, bonus: overridden(save.bonus) })),
    skills: vesper.skills.map((skill) => ({ ...skill, bonus: overridden(skill.bonus) })),
    money: { copper: 123456, silver: 98765, electrum: 0, gold: 10250, platinum: 2 },
    items: vesper.items.map((item, index) =>
        index === 0
            ? {
                  ...item,
                  name: 'Quarterstaff of the seven silver rivers',
                  quantity: 20,
                  equipped: true,
                  equipped_slot: 'Strapped underneath the cloak',
              }
            : item,
    ),
};

module.exports = [
    // 360 is the narrowest phone. At 850 a scrollbar leaves Stats barely room for badges beside
    // their bonuses. Desktop shows Stats beside Gear.
    ['stats', 'Set by you', [360, NARROWEST.tablet, 850, NARROWEST.tabletLandscape]],
    ['gear', 'Strapped underneath the cloak', [360, ...NARROWEST_WIDTHS]],
    ['character', 'Ranger 1', [360, ...NARROWEST_WIDTHS]],
].map(([tab, shows, widths]) => ({
    name: `sheet ${tab} with long content`,
    route: `/characters/vesper?tab=${tab}`,
    shows,
    reply: () => ({ status: 200, body: crowdedSheet }),
    widths,
    fits: true,
    reuseAcrossWidths: true,
}));
