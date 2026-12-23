import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

import type { CharacterSheet } from './character-sheet';
import type { CharacterList } from './characters';
import { ApiError } from './client';

/** Highest level first, then by name, as the API sorts them by default. */
const sheets = (['thorn', 'alarra', 'vesper', 'brenna'] as const).map(loadSheetFixture);

/** The character list in fixture mode, whatever the search and sort. */
export const fixtureList: CharacterList = { characters: sheets, drafts: [] };

/**
 * Answers for one character in fixture mode, as the API would. Throws a 404 for an id that isn't a
 * fixture's.
 *
 * @param id - A fixture's id, such as `brenna`, or `loading`, which never answers so that the
 *   loading state stays on screen.
 */
export async function fixtureSheet(id: string): Promise<CharacterSheet> {
    if (id === 'loading') return new Promise(() => {});

    const sheet = sheets.find((one) => one.id === id);
    if (!sheet) throw new ApiError(404, 'not_found', 'No such fixture.');

    return sheet;
}
