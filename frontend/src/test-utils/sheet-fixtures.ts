import type { CharacterSheet } from '@/api/character-sheet';

import alarra from '../../../contracts/character-sheet/alarra.json';
import brenna from '../../../contracts/character-sheet/brenna.json';
import thorn from '../../../contracts/character-sheet/thorn.json';
import vesper from '../../../contracts/character-sheet/vesper.json';

/** The golden fixtures, which the API's own tests also use. */
const fixtures = { alarra, brenna, thorn, vesper };

export type SheetFixtureName = keyof typeof fixtures;

/**
 * Loads a golden fixture as the API would send it. Each call returns a copy, so a test can change
 * its sheet without changing another test's.
 */
export function loadSheetFixture(name: SheetFixtureName): CharacterSheet {
    // Importing JSON widens a value such as 'str' to string, so the type has to be asserted here.
    // scripts/sheet-contract.test.js checks that the files really match it.
    return structuredClone(fixtures[name]) as CharacterSheet;
}

/** The same character without a way to cast or a spell, so without a Spells section. */
export function withoutSpells(sheet: CharacterSheet): CharacterSheet {
    return { ...sheet, spellcasting: [], spells: [] };
}
