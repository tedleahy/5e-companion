// cspell:words esac
const { spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { categoryOf, sizeTable, withSizeTable } = require('./pr-size');

describe('categoryOf', () => {
    it.each([
        ['frontend/src/screens/character-sheet/index.tsx', 'App code'],
        ['frontend/src/app/index.tsx', 'App code'],
        ['backend/app/services/hit_points.rb', 'App code'],
        ['backend/db/migrate/20261201000000_create_characters.rb', 'App code'],
        ['backend/config/routes.rb', 'App code'],
        ['backend/config/srd/summaries.yml', 'App code'],
        ['frontend/src/components/side-panel.test.tsx', 'Tests'],
        ['frontend/src/screens/component-library.test.tsx', 'Tests'],
        ['frontend/src/test-utils/with-surfaces.tsx', 'Tests'],
        ['frontend/scripts/a11y/pages/3.2e.js', 'Tests'],
        ['frontend/scripts/overlay-smoke.js', 'Tests'],
        ['backend/test/services/effect_expiry_test.rb', 'Tests'],
        ['frontend/src/app/component-library.tsx', 'Tooling and config'],
        ['frontend/src/screens/component-library-surfaces.tsx', 'Tooling and config'],
        ['frontend/scripts/capture-frames.js', 'Tooling and config'],
        ['frontend/package.json', 'Tooling and config'],
        ['backend/config/puma.rb', 'Tooling and config'],
        ['bin/step-next', 'Tooling and config'],
        ['.github/workflows/pr-size.yml', 'Tooling and config'],
        ['compose.yaml', 'Tooling and config'],
        ['frontend/package-lock.json', 'Generated and data files'],
        ['backend/db/structure.sql', 'Generated and data files'],
        ['backend/db/queue_schema.rb', 'Generated and data files'],
        ['contracts/character-sheet/writes/money.json', 'Generated and data files'],
        ['AGENTS.md', 'Docs and mockups'],
        ['frontend/README.md', 'Docs and mockups'],
        ['docs/sheet-build/milestone-3.html', 'Docs and mockups'],
        ['mockups/character-sheet.html', 'Docs and mockups'],
        ['new-folder/file.js', 'Other'],
    ])('puts %s in %s', (file, category) => {
        expect(categoryOf(file)).toBe(category);
    });
});

describe('sizeTable', () => {
    it('adds up each category, leaves out the empty ones and puts app code first', () => {
        const table = sizeTable([
            changed('docs/product.md', 30, 0),
            changed('backend/test/models/character_test.rb', 20, 5),
            changed('backend/app/models/character.rb', 7, 2),
            changed('frontend/src/theme/colors.ts', 3, 1),
            changed('frontend/assets/images/icon.png', 0, 0),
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

    it('leaves out the table when no lines changed', () => {
        expect(sizeTable([changed('frontend/assets/images/icon.png', 0, 0)])).toBe(
            '**Size: no app code** (+0 −0 in total)',
        );
    });
});

describe('withSizeTable', () => {
    it('goes above the description', () => {
        expect(withSizeTable('## Context\nWhy.', 'TABLE')).toBe(
            '<!-- pr-size:start -->\n\nTABLE\n\n<!-- pr-size:end -->\n\n## Context\nWhy.',
        );
    });

    it('replaces an older table and keeps everything else', () => {
        const old = withSizeTable('## Context\nWhy.', 'OLD');

        expect(withSizeTable(`Added above.\n\n${old}`, 'NEW')).toBe(
            withSizeTable('Added above.\n\n\n\n## Context\nWhy.', 'NEW'),
        );
    });

    it('changes nothing when the table is up to date', () => {
        const body = withSizeTable('## Context\r\nWhy.\r\n', 'TABLE');

        expect(withSizeTable(body, 'TABLE')).toBe(body);
    });

    it('works on an empty description', () => {
        expect(withSizeTable('', 'TABLE')).toBe(
            '<!-- pr-size:start -->\n\nTABLE\n\n<!-- pr-size:end -->',
        );
    });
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
        const result = run({ body: '## Context', pages: [files, files] });

        expect(result.status).toBe(0);

        expect(sent().body).toBe(withSizeTable('## Context', sizeTable([...files, ...files])));
    });

    it('sends nothing when the table is up to date', () => {
        const result = run({ body: withSizeTable('## Context', sizeTable(files)), pages: [files] });

        expect(result.status).toBe(0);

        expect(sent()).toBeNull();
    });

    it('only prints the table with --print', () => {
        const result = run({ body: null, pages: [files], args: ['7', '--print'] });

        expect(result.stdout).toBe(`${sizeTable(files)}\n`);

        expect(sent()).toBeNull();
    });

    it('fails when GitHub leaves files out of its list', () => {
        const result = run({ body: '', pages: [files], changedFiles: 3001 });

        expect(result.status).not.toBe(0);

        expect(result.stderr).toContain('GitHub listed 1 of 3001 changed files.');

        expect(sent()).toBeNull();
    });

    it('refuses anything but a pull request number', () => {
        const result = run({ body: '', pages: [files], args: ['7/merge'] });

        expect(result.status).toBe(1);

        expect(result.stderr).toContain('Usage:');
    });

    function run({ body, pages, changedFiles = pages.flat().length, args = ['7'] }) {
        writeFileSync(path.join(root, 'files.json'), JSON.stringify(pages));
        writeFileSync(
            path.join(root, 'pull.json'),
            JSON.stringify({ body, changed_files: changedFiles }),
        );
        return spawnSync(process.execPath, [path.join(__dirname, 'pr-size.js'), ...args], {
            encoding: 'utf8',
            env: { ...process.env, PATH: `${root}${path.delimiter}${process.env.PATH}` },
        });
    }

    function sent() {
        const file = path.join(root, 'sent.json');
        return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    }
});

function changed(filename, additions, deletions) {
    return { filename, additions, deletions };
}
