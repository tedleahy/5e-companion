import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { CharacterSheet } from '@/api/character-sheet';

/** The characters with a golden fixture, which the API's own tests also use. */
export const SHEET_FIXTURES = ['brenna', 'alarra', 'thorn', 'vesper'] as const;

/** Reads a golden fixture from disk, so each call returns a copy the test is free to change. */
export function loadSheetFixture(name: (typeof SHEET_FIXTURES)[number]): CharacterSheet {
    const file = path.resolve(__dirname, `../../../contracts/character-sheet/${name}.json`);
    return JSON.parse(readFileSync(file, 'utf8'));
}
