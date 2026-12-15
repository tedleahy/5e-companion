const { spawnSync } = require('node:child_process');
const { accessSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const frontend = path.resolve(__dirname, '..');
const repository = path.resolve(frontend, '..');
const config = path.join(frontend, 'cspell.json');
const executable = path.join(frontend, 'node_modules/.bin/cspell');
const temporaryDirectories = [];
const files = new Map();
let output;

// These examples are intentionally wrong, but the test file must pass the real spell check.
// cspell:disable
const rejectedSources = [
    ['camelCase', 'export const inkColour = 1;', 'Colour'],
    ['snake_case', 'export const armor_colour = 1;', 'colour'],
    ['upper case', "export const ink = 'GREY';", 'GREY'],
    ['copy', "export const label = 'Choose your armour';", 'armour'],
    ['an unknown word', "export const label = 'mispellzzword';", 'mispellzzword'],
];
const flaggedForms = [
    'levelling',
    'levelled',
    'honour',
    'favour',
    'favourite',
    'behaviour',
    'neighbour',
    'centre',
    'metre',
    'defence',
    'offence',
    'catalogue',
    'travelling',
    'cancelled',
    'labelled',
    'modelled',
    'organise',
    'recognise',
    'realise',
    'analyse',
    'customise',
    'initialise',
    'normalise',
    'synthesise',
    'colours',
    'armours',
    'favourites',
    'organised',
    'organising',
    'recognised',
    'recognising',
    'customised',
    'customising',
];
// cspell:enable
const acceptedWords = [
    'color armor gray leveling leveled honor favor favorite behavior neighbor center meter defense offense catalog traveling canceled labeled modeled organize recognize realize analyze customize initialize normalize synthesize',
    'cantrip',
    'dialogue',
];
const backendScopes = [
    ['backend/app/controllers', 'example_controller.rb'],
    ['backend/app/mailers', 'example_mailer.rb'],
    ['backend/app/models', 'example.rb'],
    ['backend/app/views', 'example.html.erb'],
    ['backend/config/locales', 'example.yml'],
];
const excludedScopes = ['docs', 'mockups'];
// cspell:disable-next-line
const badWord = 'mispellzzword';

beforeAll(() => {
    accessSync(config);
    accessSync(executable);
    // This folder uses frontend spelling rules without creating Expo routes.
    const examples = makeDirectory(frontend);
    rejectedSources.forEach(([name, source], index) => {
        writeExample(name, examples, `rejected-${index}.ts`, source);
    });
    flaggedForms.forEach((word, index) => {
        writeExample(word, examples, `flagged-${index}.ts`, `export const label = '${word}';`);
    });
    acceptedWords.forEach((words, index) => {
        writeExample(words, examples, `accepted-${index}.ts`, `export const label = '${words}';`);
    });
    backendScopes.forEach(([parent, name]) => {
        writeExample(parent, makeDirectory(path.join(repository, parent)), name, `# ${badWord}\n`);
    });
    excludedScopes.forEach((parent) => {
        writeExample(
            parent,
            makeDirectory(path.join(repository, parent)),
            'spelling-example.md',
            `${badWord}\n`,
        );
    });
    const result = spawnSync(
        process.execPath,
        [
            executable,
            'lint',
            '--config',
            config,
            '--no-progress',
            '--no-summary',
            '--no-cache',
            '--file-list',
            'stdin',
            '--no-must-find-files',
        ],
        {
            cwd: frontend,
            input: [...files.values()].join('\n') + '\n',
            encoding: 'utf8',
            timeout: 10000,
        },
    );
    if (result.error) throw result.error;
    output = result.stdout + result.stderr;
    // The rejected examples must produce spelling issues, not a CLI/configuration error.
    expect(result.status).toBe(1);
});

afterAll(() => {
    for (const directory of temporaryDirectories) {
        rmSync(directory, { recursive: true, force: true });
    }
});

/** Registers cleanup before writing any examples, including when setup fails. */
function makeDirectory(parent) {
    const directory = mkdtempSync(path.join(parent, 'spelling-check-'));
    temporaryDirectories.push(directory);
    return directory;
}

/** Associates a case with its own real file for the shared cspell invocation. */
function writeExample(key, directory, name, source) {
    const file = path.join(directory, name);
    writeFileSync(file, source);
    files.set(key, file);
}

/** Selects only this case's diagnostics from cspell's shared output. */
function issuesFor(key) {
    const file = files.get(key);
    const names = [file, path.relative(frontend, file), path.relative(repository, file)];
    return output
        .split('\n')
        .filter((line) => names.some((name) => line.includes(`${name}:`)))
        .join('\n');
}

describe('American English spelling', () => {
    it.each(rejectedSources)('rejects %s', (name, _source, word) => {
        expect(issuesFor(name).toLowerCase()).toContain(word.toLowerCase());
    });

    it.each(flaggedForms)('rejects the flagged form %s', (word) => {
        expect(issuesFor(word).toLowerCase()).toContain(word);
    });

    it.each(acceptedWords)('accepts %s', (words) => {
        expect(issuesFor(words)).toBe('');
    });
});

describe('the configured spelling scope', () => {
    it.each(backendScopes)('checks whole files under %s, including comments', (parent, name) => {
        expect(issuesFor(parent)).toContain(badWord);

        expect(issuesFor(parent)).toContain(name);
    });

    it.each(excludedScopes)('excludes files under %s', (parent) => {
        expect(issuesFor(parent)).toBe('');
    });
});
