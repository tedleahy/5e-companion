// cspell:words esac
const { spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { categoryOf, sizeTable, withSizeTable } = require('./pr-size');

// Mostly the exceptions, whose folder would otherwise put them in another category.
it.each([
    ['frontend/src/app/index.tsx', 'App code'],
    ['backend/config/routes.rb', 'App code'],
    ['frontend/src/screens/component-library.test.tsx', 'Tests'],
    ['frontend/src/test-utils/with-surfaces.tsx', 'Tests'],
    ['frontend/scripts/a11y/pages/3.2e.js', 'Tests'],
    ['frontend/scripts/overlay-smoke.js', 'Tests'],
    ['frontend/src/app/component-library.tsx', 'Tooling and config'],
    ['frontend/src/screens/component-library-surfaces.tsx', 'Tooling and config'],
    ['compose.yaml', 'Tooling and config'],
    ['frontend/package-lock.json', 'Generated and data files'],
    ['backend/db/structure.sql', 'Generated and data files'],
    ['frontend/README.md', 'Docs and mockups'],
    ['docs/sheet-build/milestone-3.html', 'Docs and mockups'],
    ['new-folder/file.js', 'Other'],
])('puts %s in %s', (file, category) => {
    expect(categoryOf(file)).toBe(category);
});

it('adds up each category, leaves out the empty ones and puts app code first', () => {
    const table = sizeTable([
        changed('docs/product.md', 30, 0),
        changed('backend/test/models/character_test.rb', 20, 5),
        changed('backend/app/models/character.rb', 7, 2),
        changed('frontend/src/theme/colors.ts', 3, 1),
    ]);

    const expected = [
        '**Size: +10 −3 of app code** (+60 −8 in total)',
        '',
        '| | Added | Removed |',
        '|---|--:|--:|',
        '| **App code** | **+10** | **−3** |',
        '| Tests | +20 | −5 |',
        '| Docs and mockups | +30 | −0 |',
    ].join('\n');
    expect(table).toBe(expected);
});

it('says when there is no app code', () => {
    expect(sizeTable([changed('docs/product.md', 30, 4)])).toContain(
        '**Size: no app code** (+30 −4 in total)',
    );
});

it('replaces an older table and keeps the rest of the description', () => {
    const old = withSizeTable('## Context\nWhy.', 'OLD');

    expect(withSizeTable(old, 'NEW')).toBe(
        '<!-- pr-size:start -->\n\nNEW\n\n<!-- pr-size:end -->\n\n## Context\nWhy.',
    );
});

describe('the command', () => {
    const files = [changed('backend/app/models/character.rb', 7, 2)];
    let root;

    beforeEach(() => {
        root = mkdtempSync(path.join(tmpdir(), 'pr-size-'));
        // Stands in for gh: answers from files, and saves what an update sends.
        const stub = [
            '#!/usr/bin/env bash',
            'case "$*" in',
            `    *PATCH*) cat > '${root}/sent.json' ;;`,
            `    */files) cat '${root}/files.json' ;;`,
            `    *) cat '${root}/pull.json' ;;`,
            'esac',
        ].join('\n');
        writeFileSync(path.join(root, 'gh'), stub, { mode: 0o755 });
    });

    afterEach(() => rmSync(root, { recursive: true, force: true }));

    it('updates the description, counting files from every page', () => {
        run({ pages: [files, files], changedFiles: 2 });

        const { body } = JSON.parse(readFileSync(path.join(root, 'sent.json'), 'utf8'));
        expect(body).toBe(withSizeTable('## Context', sizeTable([...files, ...files])));
    });

    it('fails when GitHub leaves files out of its list', () => {
        const result = run({ pages: [files], changedFiles: 3001 });

        expect(result.stderr).toContain('GitHub listed 1 of 3001 changed files.');

        expect(existsSync(path.join(root, 'sent.json'))).toBe(false);
    });

    function run({ pages, changedFiles }) {
        const pull = { body: '## Context', changed_files: changedFiles };
        writeFileSync(path.join(root, 'files.json'), JSON.stringify(pages));
        writeFileSync(path.join(root, 'pull.json'), JSON.stringify(pull));
        return spawnSync(process.execPath, [path.join(__dirname, 'pr-size.js'), '7'], {
            encoding: 'utf8',
            env: { ...process.env, PATH: `${root}${path.delimiter}${process.env.PATH}` },
        });
    }
});

function changed(filename, additions, deletions) {
    return { filename, additions, deletions };
}
