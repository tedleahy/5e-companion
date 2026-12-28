const { execFileSync } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const { loadWriteExamples } = require('../src/test-utils/sheet-fixtures');

const contract = path.resolve(__dirname, '../../contracts/character-sheet');
const types = path.resolve(__dirname, '../src/api/character-sheet');
const writeTypes = path.resolve(__dirname, '../src/api/character-sheet-writes');

/**
 * Compiles sheets as `CharacterSheet` and returns the compiler's complaints, or an empty string
 * when they all fit.
 *
 * @param sheets - The text of each sheet's JSON, by a name to show in the complaints.
 */
function typeErrors(sheets) {
    return compileErrors(
        Object.fromEntries(
            Object.entries(sheets).map(([name, json]) => [
                name,
                `import type { CharacterSheet } from '${types}';\nexport const sheet: CharacterSheet = ${json};\n`,
            ]),
        ),
    );
}

/**
 * Compiles TypeScript and returns the compiler's complaints, or an empty string. Callers paste JSON
 * into typed constants, because importing it would widen a value such as 'str' to string and hide a
 * wrong one.
 *
 * @param sources - The text of each file, by a name to show in the complaints.
 */
function compileErrors(sources) {
    const scratch = mkdtempSync(path.join(tmpdir(), 'sheet-contract-'));
    try {
        const files = Object.entries(sources).map(([name, source]) => {
            const file = path.join(scratch, `${name}.ts`);
            writeFileSync(file, source);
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

test('the shared conditions match their type', () => {
    const conditions = readFileSync(path.join(contract, 'catalog/conditions.json'), 'utf8');
    const source = `import type { StandardCondition } from '${types}';
export const conditions: StandardCondition[] = ${conditions};
`;
    expect(compileErrors({ conditions: source })).toBe('');
}, 30_000);

/** The type of each example file's request body. */
const REQUEST_TYPES = {
    notes: 'NotesWrite',
    resources: 'ResourceWrite',
    money: 'MoneyWrite',
    'hit-points': 'HitPointsWrite',
    status: 'StatusWrite',
    rest: 'RestWrite',
};

test('every write example has a typed request, reply and complete sheets', () => {
    expect(readdirSync(path.join(contract, 'writes')).sort()).toEqual(
        Object.keys(REQUEST_TYPES)
            .map((name) => `${name}.json`)
            .sort(),
    );

    const sources = Object.entries(REQUEST_TYPES).map(([name, request]) => {
        const constants = loadWriteExamples(name).flatMap((example, index) => {
            const { before, after, response, preview } = example;
            return [
                [`before${index}: WholeSheet`, before],
                after && [`after${index}: WholeSheet`, after],
                [`request${index}: ${request}`, example.request.body],
                response.body && [`refusal${index}: WriteRefusal`, response.body],
                preview && [`preview${index}: RestPreview`, preview],
            ].filter(Boolean);
        });
        const lines = constants.map(
            ([declaration, value]) => `export const ${declaration} = ${JSON.stringify(value)};\n`,
        );
        return [
            name,
            `import type { ActiveCondition, CharacterSheet } from '${types}';
import type { ${request}, RestPreview, WriteRefusal } from '${writeTypes}';
type WholeSheet = CharacterSheet & { conditions: Required<ActiveCondition>[] };
${lines.join('')}`,
        ];
    });
    expect(compileErrors(Object.fromEntries(sources))).toBe('');
}, 30_000);

test("a refusal can be Rails' reply to a missing token, which no example shows", () => {
    const body = {
        error: { code: 'unauthorized', message: 'A valid bearer token is required.' },
    };
    const source = `import type { WriteRefusal } from '${writeTypes}';
export const refusal: WriteRefusal = ${JSON.stringify(body)};
`;
    expect(compileErrors({ refusal: source })).toBe('');
}, 30_000);
