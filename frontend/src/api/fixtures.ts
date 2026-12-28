import { loadSheetFixture, loadWriteExamples } from '@/test-utils/sheet-fixtures';

import type { CharacterSheet } from './character-sheet';
import { sameApartFromVersion, type CharacterList } from './characters';
import { ApiError } from './client';

/**
 * Highest level first, then by name, as the API sorts them by default. Saved changes replace a sheet
 * here, and last until the app reloads.
 */
const sheets = (['thorn', 'alarra', 'vesper', 'brenna'] as const).map(loadSheetFixture);

/** The character list in fixture mode, whatever the search and sort. */
export function fixtureList(): CharacterList {
    return { characters: [...sheets], drafts: [] };
}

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

/** Every shared example, with its sheets worked out. */
const examples = (['hit-points', 'money', 'notes', 'resources', 'rest', 'status'] as const).flatMap(
    loadWriteExamples,
);

/** The reply to a change that the examples don't show. */
const NO_EXAMPLE = {
    status: 422,
    body: {
        error: { code: 'invalid_input', message: 'Fixture mode has no example of this change.' },
    },
};

/**
 * Answers a change in fixture mode as the shared examples do, and keeps the sheet it leads to. The
 * example has to start from the sheet as it is now, whatever its version. Throws a 422 for a change
 * with no such example, because working out the result would take the rules that Rails has.
 *
 * @param id - A fixture's id.
 * @param path - Which request it is, by its path under the character.
 * @param body - The change, whose version is ignored.
 */
export async function fixtureWrite(
    id: string,
    path: string,
    body: object,
): Promise<CharacterSheet> {
    const sheet = await fixtureSheet(id);
    const example = examples.find(
        ({ before, request }) =>
            request.path === `/api/v1/characters/${id}/${path}` &&
            sameApartFromVersion(request.body, body) &&
            sameApartFromVersion(before, sheet),
    );

    if (!example?.after) {
        const { status, body: refusal } = example?.response ?? NO_EXAMPLE;
        const { code, message = code } = refusal!.error as { code: string; message?: string };
        throw new ApiError(status, code, message);
    }

    const { before, after } = example;
    const lock_version = sheet.lock_version + after.lock_version - before.lock_version;
    const saved = { ...structuredClone(after), lock_version };
    sheets[sheets.indexOf(sheet)] = saved;
    return saved;
}
