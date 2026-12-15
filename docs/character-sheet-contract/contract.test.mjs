// Checks the fixtures against their types, Vesper against the SRD and the plan's rules, and the
// mockup's frames against both. From frontend/, so mise picks its Node version:
//
//   env mise exec -- node --test ../docs/character-sheet-contract/contract.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const folder = dirname(fileURLToPath(import.meta.url));
const root = join(folder, '../..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const srd = (name) => JSON.parse(read(`srd-json-files/5e-SRD-${name}.json`));
const fixture = (name) => JSON.parse(read(`docs/character-sheet-contract/${name}.json`));
const mockup = read('mockups/character-sheet.html');

// A function, so a missing fixture fails each test that reads it instead of the whole file.
const vesper = () => fixture('vesper');

const modifier = (sheet, ability) => {
    const { score } = sheet.abilities.find((entry) => entry.ability === ability);
    return Math.floor((score - 10) / 2);
};
const derived = (value) => ({ value, calculated: value, override: null });
const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const signed = (number) => (number < 0 ? `${number}` : `+${number}`);

/** The markup of one `<template>` in the mockup. */
const template = (id) => {
    const match = mockup.match(new RegExp(`<template id="tpl-${id}"[^>]*>([\\s\\S]*?)</template>`));
    assert.ok(match, `the mockup has no tpl-${id}`);
    return match[1];
};

/** The words a template shows, with tags dropped and the entities the mockup uses decoded. */
const words = (html) =>
    html
        .replace(/<[^>]+>/g, ' ')
        .replace(/&rsquo;/g, "'")
        .replace(/&hellip;/g, '…')
        .replace(/&ndash;/g, '–')
        .replace(/&minus;/g, '−')
        .replace(/\s+/g, ' ')
        .replace(/ ([.,])/g, '$1')
        .trim();

test('every fixture typechecks against CharacterSheet', () => {
    // A JSON import widens 'str' to string, so each fixture is pasted into a typed constant.
    const scratch = mkdtempSync(join(folder, '.typecheck-'));
    try {
        for (const name of ['brenna', 'alarra', 'thorn', 'vesper']) {
            const json = read(`docs/character-sheet-contract/${name}.json`);
            writeFileSync(
                join(scratch, `${name}.ts`),
                `import type { CharacterSheet } from '../character-sheet';\nexport const sheet: CharacterSheet = ${json};\n`,
            );
        }
        const files = ['brenna', 'alarra', 'thorn', 'vesper'].map((name) => join(scratch, `${name}.ts`));
        const tsc = join(root, 'frontend/node_modules/typescript/bin/tsc');
        try {
            execFileSync(process.execPath, [tsc, '--ignoreConfig', '--noEmit', '--strict', ...files]);
        } catch (error) {
            assert.fail(error.stdout?.toString() || error.message);
        }
    } finally {
        rmSync(scratch, { recursive: true });
    }
});

test('her scores, levels and ranks give her modifiers, saves, skills and passives', () => {
    const sheet = vesper();
    assert.equal(sheet.total_level, 7);
    assert.equal(sheet.proficiency_bonus, 3);

    assert.deepEqual(
        sheet.abilities.map((entry) => entry.ability),
        ABILITIES,
    );
    for (const { ability, modifier: shown } of sheet.abilities) {
        assert.equal(shown, modifier(sheet, ability), ability);
    }

    // Wizard is her first class, so it gives both saves.
    assert.deepEqual(
        sheet.saving_throws.map((save) => save.ability),
        ABILITIES,
    );
    for (const { ability, proficient, bonus } of sheet.saving_throws) {
        assert.equal(proficient, ['int', 'wis'].includes(ability), ability);
        assert.deepEqual(bonus, derived(modifier(sheet, ability) + (proficient ? 3 : 0)), ability);
    }

    const times = { expertise: 2, proficient: 1 };
    const skills = fixture('brenna').skills;
    assert.equal(sheet.skills.length, 18);
    sheet.skills.forEach((skill, index) => {
        const { key, name, ability } = skills[index];
        assert.deepEqual([skill.key, skill.name, skill.ability], [key, name, ability]);
        assert.deepEqual(
            skill.bonus,
            derived(modifier(sheet, ability) + 3 * (times[skill.rank] ?? 0)),
            key,
        );
    });

    for (const [key, passive] of Object.entries(sheet.passives)) {
        assert.equal(passive, 10 + sheet.skills.find((skill) => skill.key === key).bonus.value, key);
    }
});

test('her gear, race and class give her armor class, initiative, speed and casting numbers', () => {
    const sheet = vesper();
    const leather = srd('Equipment').find((item) => item.index === 'leather-armor');
    assert.ok(sheet.items.some((item) => item.name === 'Leather armor' && item.equipped));
    assert.deepEqual(
        sheet.armor_class,
        derived(leather.armor_class.base + modifier(sheet, 'dex')),
    );

    assert.deepEqual(sheet.initiative, derived(modifier(sheet, 'dex')));
    assert.deepEqual(sheet.speed, derived(srd('Races').find((race) => race.index === 'gnome').speed));

    assert.equal(sheet.spellcasting.length, 1);
    const [card] = sheet.spellcasting;
    assert.deepEqual([card.name, card.detail, card.ability], ['Wizard', 'Level 5', 'int']);
    assert.deepEqual(card.save_dc, derived(8 + 3 + modifier(sheet, 'int')));
    assert.deepEqual(card.attack_bonus, derived(3 + modifier(sheet, 'int')));
    assert.deepEqual(
        card.resource_ids,
        sheet.resources.filter(({ kind }) => kind === 'spell_slots').map(({ id }) => id),
    );
});

test('her slots come from the wizard levels, and her resources follow the order rule', () => {
    const sheet = vesper();
    const wizard5 = srd('Levels').find((row) => row.index === 'wizard-5').spellcasting;
    const slots = sheet.resources.filter((resource) => resource.kind === 'spell_slots');
    assert.deepEqual(
        slots.map((slot) => [slot.slot_level, slot.maximum]),
        [1, 2, 3].map((level) => [level, wizard5[`spell_slots_level_${level}`]]),
    );

    assert.deepEqual(
        sheet.resources.map(({ name, kind, maximum, reset_on }) => [name, kind, maximum, reset_on]),
        [
            ['1st-level slots', 'spell_slots', 4, 'long_rest'],
            ['2nd-level slots', 'spell_slots', 3, 'long_rest'],
            ['3rd-level slots', 'spell_slots', 2, 'long_rest'],
            ['Arcane recovery', 'other', 1, 'long_rest'],
            ['Portent', 'other', 2, 'long_rest'],
            ['Wizard hit dice', 'hit_dice', 5, 'long_rest'],
            ['Rogue hit dice', 'hit_dice', 2, 'long_rest'],
        ],
    );

    // Half her wizard level, rounded up, is the most it recovers. It's spent on a short rest.
    const recovery = /^(Regain u|U)p to three slot levels after a short rest/;
    assert.match(sheet.resources.find(({ name }) => name === 'Arcane recovery').summary, recovery);
    const features = sheet.feature_groups.flatMap((group) => group.features);
    assert.match(features.find(({ name }) => name === 'Arcane recovery').summary, recovery);
    for (const { name, current, maximum } of sheet.resources) assert.ok(current <= maximum, name);
});

test('her attacks are weapons, then damaging cantrips, then spells that keep attacking', () => {
    const sheet = vesper();
    const equipment = srd('Equipment');
    const dex = modifier(sheet, 'dex');
    const [crossbow, dagger, fireBolt, sphere, ...others] = sheet.attacks;
    assert.deepEqual(others, []);

    for (const [attack, index] of [
        [crossbow, 'crossbow-light'],
        [dagger, 'dagger'],
    ]) {
        const weapon = equipment.find((item) => item.index === index);
        const { normal, long } = weapon.throw_range ?? weapon.range;
        assert.deepEqual(attack.range, { normal, long }, index);
        assert.equal(attack.attack_bonus, dex + 3, index);
        assert.deepEqual(
            attack.damage,
            [{ dice: `${weapon.damage.damage_dice}+${dex}`, type: 'piercing' }],
            index,
        );
        assert.deepEqual(
            attack.properties.map((property) => property.toLowerCase()),
            weapon.properties.map(({ name }) => name.toLowerCase()).filter((name) => name !== 'monk'),
            index,
        );

        // Her item line is the damage, then the properties, with the distance after thrown or ammunition.
        const properties = attack.properties.map((property) =>
            property.toLowerCase().replace(/^(thrown|ammunition)$/, `$1 ${normal}/${long} ft`),
        );
        assert.equal(
            sheet.items.find((item) => item.name === attack.name).summary,
            [`${weapon.damage.damage_dice} piercing`, ...properties].join(', '),
            index,
        );
    }
    assert.deepEqual([crossbow.reach, dagger.reach], [null, 5]);

    const [card] = sheet.spellcasting;
    assert.deepEqual([fireBolt.name, fireBolt.attack_bonus], ['Fire bolt', card.attack_bonus.value]);
    assert.deepEqual(fireBolt.damage, [{ dice: '2d10', type: 'fire' }]);

    assert.deepEqual([sphere.name, sphere.action_type], ['Flaming sphere', 'bonus_action']);
    assert.deepEqual(sphere.save, { ability: 'dex', dc: card.save_dc.value });
    assert.deepEqual(sphere.damage, [{ dice: '2d6', type: 'fire' }]);

    for (const attack of [fireBolt, sphere]) {
        const spell = srd('Spells').find(({ name }) => name.toLowerCase() === attack.name.toLowerCase());
        assert.deepEqual(attack.range, { normal: parseInt(spell.range, 10), long: null }, attack.name);

        const { paths } = sheet.spells.find(({ name }) => name === attack.name);
        assert.ok(paths[0].prepared, `${attack.name} is prepared`);
    }
});

test('her actions follow the group order, and the counts in them are right', () => {
    const sheet = vesper();
    assert.deepEqual(
        sheet.actions.map(({ type, kind, name }) => [type, kind, name]),
        [
            ['action', 'cast_a_spell', 'Cast a spell'],
            ['action', 'common_actions', 'Common actions'],
            ['bonus_action', 'feature', 'Cunning action'],
            ['reaction', 'opportunity_attack', 'Opportunity attack'],
            ['no_action', 'feature', 'Portent'],
            ['no_action', 'feature', 'Sneak attack'],
        ],
    );

    const line = (name) => sheet.actions.find((action) => action.name === name).summary;
    const left = sheet.resources
        .filter((resource) => resource.kind === 'spell_slots')
        .reduce((sum, slot) => sum + slot.current, 0);
    assert.deepEqual([sheet.spellcasting[0].preparation.prepared, left], [8, 4]);
    assert.equal(line('Cast a spell'), 'Eight prepared, four slots left');

    // The crossbow comes first in the table but has no melee use, so the dagger is named.
    assert.equal(line('Opportunity attack'), 'Dagger, +6 to hit');

    const portent = sheet.resources.find((resource) => resource.name === 'Portent');
    assert.match(line('Portent'), new RegExp(`, ${portent.current} of ${portent.maximum} left$`));
});

test('her spells are wizard spells in order, with summaries by the formula', () => {
    const sheet = vesper();
    const spells = srd('Spells');
    const [card] = sheet.spellcasting;
    const times = { '1 action': 'Action', '1 bonus action': 'Bonus action', '1 reaction': 'Reaction' };
    const title = (text) => text[0].toUpperCase() + text.slice(1);

    for (const { name, level, summary, paths } of sheet.spells) {
        const entry = spells.find((spell) => spell.name.toLowerCase() === name.toLowerCase());
        assert.ok(entry?.classes.some((owner) => owner.index === 'wizard'), name);
        assert.equal(level, entry.level, name);
        assert.deepEqual([paths.length, paths[0].casting_source_id], [1, card.id], name);

        // She's 7th level, so a cantrip uses its 5th-level damage.
        const damage =
            entry.damage?.damage_at_character_level?.[5] ?? entry.damage?.damage_at_slot_level?.[level];
        const parts = [
            times[entry.casting_time] ?? entry.casting_time,
            entry.range.replace('feet', 'ft').replace(/^[ST]/, (letter) => letter.toLowerCase()),
        ];
        if (entry.concentration) parts.push('concentration');
        else if (entry.dc) parts.push(`${title(entry.dc.dc_type.index)} save ${card.save_dc.value}`);
        else if (!damage && entry.duration !== 'Instantaneous') parts.push(entry.duration);
        if (damage) parts.push(`${damage} ${entry.damage.damage_type.index}`);
        assert.equal(summary, parts.join(', '), name);
    }

    const order = sheet.spells.map(({ name, level }) => `${level} ${name}`);
    assert.deepEqual(order, [...order].sort());

    // 4 cantrips, and a spellbook of 6 spells plus 2 for each wizard level after the first.
    const levelled = sheet.spells.filter((spell) => spell.level > 0);
    assert.deepEqual([sheet.spells.length - levelled.length, levelled.length], [4, 14]);

    const prepared = levelled.filter((spell) => spell.paths[0].prepared).length;
    assert.deepEqual(card.preparation, { prepared, limit: 5 + modifier(sheet, 'int'), always_prepared: 0 });
});

test('her features group by class, subclass and race, and show expertise', () => {
    const sheet = vesper();
    assert.deepEqual(
        sheet.feature_groups.map(({ kind, label, features }) => [
            kind,
            label,
            features.map(({ name }) => name).join(', '),
        ]),
        [
            ['class', 'Wizard 5', 'Spellcasting, Arcane recovery'],
            ['subclass', 'Divination', 'Divination savant, Portent'],
            ['class', 'Rogue 2', "Expertise, Sneak attack, Thieves' cant, Cunning action"],
            ['race', 'Rock gnome', "Darkvision, Gnome cunning, Artificer's lore, Tinker"],
        ],
    );

    // Expertise covers two, here one skill and one tool.
    const experts = [...sheet.skills, ...sheet.proficiencies].filter(({ rank }) => rank === 'expertise');
    assert.deepEqual(
        experts.map(({ name }) => name),
        ['Investigation', "Thieves' tools"],
    );
});

test('her ids are unique, every reference resolves, and containers count their contents', () => {
    const sheet = vesper();
    const ids = [];
    const visit = (value) => {
        if (value === null || typeof value !== 'object') return;
        if (typeof value.id === 'string') ids.push(value.id);
        Object.values(value).forEach(visit);
    };
    visit(sheet);
    assert.equal(new Set(ids).size, ids.length);

    for (const { name, container_id } of sheet.items) {
        if (container_id === null) continue;
        assert.ok(sheet.items.find(({ id }) => id === container_id)?.is_container, name);
    }

    // Every spell is cast with a slot, so none names a resource of its own.
    for (const { name, paths } of sheet.spells) assert.equal(paths[0].uses_resource_id, null, name);

    for (const { id, summary } of sheet.items.filter((item) => item.is_container)) {
        const inside = sheet.items.filter((item) => item.container_id === id).length;
        assert.equal(summary, `${inside} things inside`);
    }
});

const STATES = ['sheet-loading', 'sheet-failed', 'sheet-missing', 'sheet-sparse'];

test('her display lines and the new frames use American spelling and no pronouns for her', () => {
    // The app's spelling check holds the British forms as "armour:armor".
    const { flagWords } = JSON.parse(read('frontend/cspell.json'));
    const british = new RegExp(`\\b(${flagWords.map((pair) => pair.split(':')[0]).join('|')})\\b`, 'i');
    const lines = JSON.stringify({ ...vesper(), profile: null, notes: null });
    for (const text of [lines, ...STATES.map((id) => words(template(id)))]) {
        assert.doesNotMatch(text, british);
    }
    assert.doesNotMatch(lines, /\b(she|her|hers|he|him|his|they|them|their|theirs)\b/i);
});

test("frame 6's two-class plate shows her numbers on every device", () => {
    const sheet = vesper();
    const { current, maximum } = sheet.hit_points;
    const classes = sheet.classes.map(({ name, level }) => `${name.toLowerCase()} ${level}`).join(' / ');
    const subtitle = `${sheet.ancestry.subrace_name} ${classes}, ${sheet.classes[0].subclass_name}`;
    for (const id of ['variants', 'd-variants', 't-variants']) {
        const plate = words(template(id)).match(/Vesper Quill.*?Spell save/)[0];
        const numbers = [
            subtitle,
            `${current} /${maximum} hit points`,
            `${sheet.armor_class.value} AC`,
            `${signed(sheet.initiative.value)} Initiative`,
            `${sheet.speed.value} Speed`,
            `${sheet.spellcasting[0].save_dc.value} Spell save`,
        ];
        for (const number of numbers) assert.ok(plate.includes(number), `${id}: ${number} in ${plate}`);

        const label = `aria-label="Armor class ${sheet.armor_class.value}"`;
        assert.ok(template(id).split('Vesper Quill')[1].includes(label), `${id}: ${label}`);
    }
});

test('the four new frames come last, and the first 58 keep their numbers', () => {
    const phones = [...mockup.matchAll(/^ {4}\{id:'([\w-]+)', label:/gm)].map((match) => match[1]);
    const numbered = `play play-scrolled spells detail hp variants cleric-play cleric-spells
        cleric-prepare cleric-stats cleric-ac rest-short rest-long gear character edit item-dagger
        item-move item-armour item-ring item-potion feat-darkvision feat-channel feat-invocations
        skill-medicine common-actions money list-edit add-item add-feature container remove-container
        remove-granted save-wisdom wild-shape trait-choices manual-action add-spell add-spell-path
        prof-edit add-proficiency add-language add-feature-catalog sheet-menu basic-details
        delete-character cond-static status-brenna hex-detail conc-save cast-replace death-save
        death-damage bring-back hp-compact roll-table roll-app roll-death`.split(/\s+/);
    assert.equal(numbered.length, 58);
    assert.deepEqual(phones, [...numbered, ...STATES]);
});

test('the state frames have Back, no tabs, and only their own message', () => {
    for (const [id, text] of [
        ['sheet-loading', 'Character Loading character…'],
        [
            'sheet-failed',
            "Character Couldn't load this character Check your connection and try again. If that doesn't work, the server may be having trouble. Try again",
        ],
        [
            'sheet-missing',
            'Character Character not found The link may be wrong, or the character may have been deleted or belong to another account. Back to characters',
        ],
    ]) {
        const html = template(id);
        assert.equal(words(html), text);
        assert.match(html, /<button class="icnbtn" aria-label="Back to characters">/, id);
        assert.doesNotMatch(html, /role="tab|class="tok"|Sheet menu/, id);
    }

    assert.match(template('sheet-loading'), /<svg class="spinner"/);
    assert.match(template('sheet-loading'), /role="status">Loading character&hellip;</);

    for (const id of ['sheet-failed', 'sheet-missing']) {
        assert.match(template(id), /<div class="notice" role="alert">/, id);
    }
    assert.match(template('sheet-failed'), /<button class="retry">Try again<\/button>/);

    // Going back to the list is navigation, so it's a link.
    assert.match(
        template('sheet-missing'),
        /<a class="retry" href="character-list.html">Back to characters<\/a>/,
    );
});

test("the sparse sheet shows Kethra's seed, dashes and the strip", () => {
    const html = template('sheet-sparse');
    assert.equal(
        words(html),
        [
            'K 3 Kethra Ironsong Hill dwarf paladin 3, Oath of devotion',
            '28 /28 hit points. Tap to heal or damage.',
            '18 AC – Initiative – Speed +2 Proficiency Condition Rest',
            'Play Stats Gear Character',
            "No ability scores yet. Anything that needs them shows a dash until they're entered.",
            'Resources Lay on hands Long rest − 15 /15 +',
            'Actions Action Common actions Dash, Disengage, Dodge, Help, Hide, Ready, Search',
        ].join(' '),
    );
    assert.match(html, /aria-selected="true"(?:(?!<\/button>).)*<span>Play<\/span>/);

    const strip = html.match(/<div class="warn"[\s\S]*?<\/div>\s*<\/div>/)[0];
    assert.match(strip, /<b>No ability scores yet\.<\/b>/);
    assert.doesNotMatch(strip, /<button/);

    for (const name of ['Initiative', 'Speed']) {
        assert.match(
            html,
            new RegExp(`aria-label="${name} not set"><b data-unset>&ndash;</b><em>${name}</em>`),
        );
    }
});

test("each control's name in the new frames includes the words it shows", () => {
    const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    for (const id of STATES) {
        const html = template(id);
        for (const [, tag, name, inside] of html.matchAll(
            /<(button|div(?=[^>]*role="button"))[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/\1>/g,
        )) {
            assert.ok(plain(name).includes(plain(words(inside))), `${id}, ${tag}: ${name}`);
        }
    }

    // The vitals hold divs of their own, which the pattern can't match, so they're named by their text.
    assert.doesNotMatch(template('sheet-sparse').match(/<div class="vitals"[^>]*>/)[0], /aria-label/);
});

test('the sheet plan lists the frames and records her choices', () => {
    const plan = read('docs/character-sheet-plan.md').replace(/\s+/g, ' ');
    assert.ok(
        plan.includes(
            "59. Loading 60. Couldn't load 61. Character not found 62. Sparse sheet, Kethra",
        ),
    );

    const sheet = vesper();
    const names = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];
    const scores = sheet.abilities.map(({ score }, index) => `${names[index]} ${score}`).join(', ');
    for (const choice of [
        scores,
        `armour class from 12 to ${sheet.armor_class.value}`,
        'Vesper has no background',
        'eight prepared and six not',
        '"Wizard hit dice" and "Rogue hit dice"',
        'A casting card shows the class level',
        "Divination and Portent aren't in SRD 5.1",
        'Cast a spell counts in words',
        'Flaming sphere sits in the attack table as a bonus action',
        'A class or race saved only as a name',
        'A pool too big for pips',
        "A block with nothing in it doesn't show",
    ]) {
        assert.ok(plan.includes(choice), choice);
    }
});
