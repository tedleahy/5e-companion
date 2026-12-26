const vesper = require('../../../../contracts/character-sheet/vesper.json');

/** A bonus the player set, with two digits. */
const overridden = ({ calculated }) => ({ value: 12, calculated, override: 12 });

/** Vesper with the longest content that Stats and Gear have to fit in a narrow column. */
const crowdedSheet = {
    ...vesper,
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
    // Desktop shows Stats beside Gear. 360 is the narrowest phone.
    ['stats', 'Set by you', [360, 720, 1024]],
    ['gear', 'Strapped underneath the cloak', [360, 720, 1024, 1280]],
].map(([tab, shows, widths]) => ({
    name: `sheet ${tab} with long content`,
    route: `/characters/vesper?tab=${tab}`,
    shows,
    reply: () => ({ status: 200, body: crowdedSheet }),
    widths,
    reuseAcrossWidths: true,
}));
