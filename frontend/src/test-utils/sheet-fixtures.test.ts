import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { loadSheetFixture, SHEET_FIXTURES } from './sheet-fixtures';

/**
 * Compiles every fixture as a `CharacterSheet` and returns the compiler's complaints, or an empty
 * string when they all fit. Each fixture is pasted into a typed constant, because importing the
 * JSON would widen a value such as 'str' to string and hide a wrong one.
 */
function fixtureTypeErrors(): string {
    const scratch = mkdtempSync(path.join(tmpdir(), 'sheet-fixtures-'));
    const types = path.resolve(__dirname, '../api/character-sheet');
    try {
        const files = SHEET_FIXTURES.map((name) => {
            const file = path.join(scratch, `${name}.ts`);
            const json = JSON.stringify(loadSheetFixture(name), null, 2);
            writeFileSync(
                file,
                `import type { CharacterSheet } from '${types}';\nexport const sheet: CharacterSheet = ${json};\n`,
            );
            return file;
        });
        execFileSync(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--ignoreConfig',
            '--noEmit',
            '--strict',
            ...files,
        ]);
        return '';
    } catch (error) {
        return String((error as { stdout?: Buffer }).stdout || error);
    } finally {
        rmSync(scratch, { recursive: true });
    }
}

test('every fixture matches CharacterSheet', () => {
    expect(fixtureTypeErrors()).toBe('');
}, 30_000);

test('loads a fixture by name, as a fresh copy each time', () => {
    const changed = loadSheetFixture('thorn');
    changed.name = 'Someone else';
    changed.resources.pop();

    const fresh = loadSheetFixture('thorn');
    expect(fresh.name).toBe('Thorn Grimsby');

    expect(fresh.resources).toHaveLength(3);
});
