const { execFileSync } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const contract = path.resolve(__dirname, '../../contracts/character-sheet');
const types = path.resolve(__dirname, '../src/api/character-sheet');

/**
 * Compiles sheets as `CharacterSheet` and returns the compiler's complaints, or an empty string
 * when they all fit. Each sheet is pasted into a typed constant, because importing the JSON would
 * widen a value such as 'str' to string and hide a wrong one.
 *
 * @param sheets - The text of each sheet's JSON, by a name to show in the complaints.
 */
function typeErrors(sheets) {
    const scratch = mkdtempSync(path.join(tmpdir(), 'sheet-contract-'));
    try {
        const files = Object.entries(sheets).map(([name, json]) => {
            const file = path.join(scratch, `${name}.ts`);
            writeFileSync(
                file,
                `import type { CharacterSheet } from '${types}';\nexport const sheet: CharacterSheet = ${json};\n`,
            );
            return file;
        });
        const tsc = require.resolve('typescript/bin/tsc');
        execFileSync(process.execPath, [tsc, '--ignoreConfig', '--noEmit', '--strict', ...files]);
        return '';
    } catch (error) {
        return error.stdout?.toString() || error.message;
    } finally {
        rmSync(scratch, { recursive: true });
    }
}

test('every fixture matches CharacterSheet', () => {
    const fixtures = readdirSync(contract).filter((name) => name.endsWith('.json'));
    const sheets = fixtures.map((name) => [name, readFileSync(path.join(contract, name), 'utf8')]);
    expect(typeErrors(Object.fromEntries(sheets))).toBe('');
}, 30_000);

test('an attack can force a save whose DC is unknown, before Wisdom is entered', () => {
    const alarra = JSON.parse(readFileSync(path.join(contract, 'alarra.json'), 'utf8'));
    alarra.attacks.find((attack) => attack.name === 'Sacred flame').save.dc = null;
    expect(typeErrors({ alarra: JSON.stringify(alarra) })).toBe('');
}, 30_000);
