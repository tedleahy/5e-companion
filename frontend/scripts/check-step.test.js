const { spawnSync } = require('node:child_process');
const {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const repository = path.resolve(__dirname, '../..');
let directory;

beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'check-step-'));
    git('init', '-b', 'feature/sheet-m0');
    git('config', 'user.name', 'Step tests');
    git('config', 'user.email', 'step-tests@example.com');
    write('.gitignore', '.calls\n');
    write(
        'frontend/package.json',
        JSON.stringify({
            scripts: {
                check: 'node check.cjs full',
                'check:quick': 'node check.cjs quick',
                'check:a11y': 'node check.cjs accessibility',
                'check:smoke': 'node check.cjs smoke',
            },
        }),
    );
    write(
        'frontend/check.cjs',
        `
const { appendFileSync } = require('node:fs');
const check = process.argv[2];
appendFileSync(process.env.CALLS, 'frontend ' + check + ' ' + process.cwd() + '\\n');
console.log('Frontend fixture ran');
const statuses = { accessibility: 'ACCESSIBILITY_STATUS', smoke: 'SMOKE_STATUS' };
const status = process.env[statuses[check] ?? 'FRONTEND_STATUS'];
process.exit(Number(status || 0));
`,
    );
    write(
        'backend/bin/ci',
        '#!/usr/bin/env bash\nprintf "backend %s\\n" "$PWD" >> "$CALLS"\nexit "${BACKEND_STATUS:-0}"\n',
        0o755,
    );
    write(
        'stubs/docker',
        '#!/usr/bin/env bash\nprintf "docker %s %s\\n" "$*" "$PWD" >> "$CALLS"\n',
        0o755,
    );
    // Keep version management local to this fixture while running its real npm scripts.
    write(
        'stubs/mise',
        '#!/usr/bin/env bash\nprintf "mise %s %s\\n" "$*" "$PWD" >> "$CALLS"\nshift 2\nexec "$@"\n',
        0o755,
    );
    writeBrief(['frontend/src/**']);
    write('frontend/src/existing.js', 'original\n');
    write('outside.txt', 'original\n');
    mkdirSync(path.join(directory, 'bin'));
    // Track the checker in the base so the fixture only measures each test's changes.
    // A missing implementation must throw, rather than look like a rejected diff.
    copyFileSync(path.join(repository, 'bin/check-step'), path.join(directory, 'bin/check-step'));
    copyFileSync(
        path.join(repository, 'bin/check-milestone'),
        path.join(directory, 'bin/check-milestone'),
    );
    commit('Fixture base');
    git('branch', 'main');
    git('switch', '-c', 'step');
});

afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
});

/** Writes a fixture file relative to the temporary repository. */
function write(name, content, mode) {
    const file = path.join(directory, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content, { mode });
}

/** Fails fixture setup immediately if git cannot create the requested history. */
function git(...args) {
    const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr || String(result.error));
    return result.stdout;
}

function commit(message) {
    const files = git('ls-files', '--cached', '--others', '--exclude-standard').trim().split('\n');
    git('add', '--', ...files);
    git('commit', '-m', message);
}

/** Supplies the brief fields the checker reads; omitting expected size is supported. */
function writeBrief(allowed, expected = 140) {
    write(
        'docs/sheet-build/briefs/0.2a.md',
        [
            'Milestone branch: feature/sheet-m0     Step branch: step',
            ...(expected === null ? [] : [`Expected size: about ${expected} lines of code`]),
            '```allowed',
            ...allowed,
            '```',
            '',
        ].join('\n'),
    );
}

/** Runs only the copied checker and fixture npm scripts, never this repo's Jest suite. */
function check(args = ['0.2a'], environment = {}, command = 'check-step') {
    const result = spawnSync('bash', [path.join(directory, 'bin', command), ...args], {
        cwd: path.join(directory, 'frontend'),
        env: {
            ...process.env,
            PATH: `${path.join(directory, 'stubs')}${path.delimiter}${process.env.PATH}`,
            CALLS: path.join(directory, '.calls'),
            ...environment,
        },
        encoding: 'utf8',
        timeout: 15000,
    });
    if (result.error) throw result.error;
    let calls = '';
    try {
        calls = readFileSync(path.join(directory, '.calls'), 'utf8');
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
    return { status: result.status, output: result.stdout + result.stderr, calls };
}

describe('step scope', () => {
    it('passes an allowed diff and runs tools from their pinned folder', () => {
        write('frontend/src/existing.js', 'changed\n');
        const result = check();
        expect(result.status).toBe(0);

        expect(result.calls).toContain(`mise exec -- npm run check ${directory}/frontend`);

        expect(result.calls).toContain(`frontend full ${directory}/frontend`);

        expect(result.output).toMatch(/scope[^\n]*passed/i);

        expect(result.output).toMatch(/frontend[^\n]*passed/i);

        expect(result.output).toMatch(/backend[^\n]*skipped/i);

        expect(result.output).toMatch(/backend[^\n]*(?:no|unchanged|not|without)/i);
    });

    it.each(['committed', 'staged', 'unstaged', 'untracked', 'deleted', 'renamed'])(
        'warns and names an outside path without failing when %s',
        (state) => {
            if (state === 'untracked') write('untracked.txt', 'new\n');
            else if (state === 'deleted') rmSync(path.join(directory, 'outside.txt'));
            else if (state === 'renamed') git('mv', 'outside.txt', 'frontend/src/moved.js');
            else {
                write('outside.txt', 'changed\n');
                if (state === 'staged') git('add', 'outside.txt');
                if (state === 'committed') commit('Outside change');
            }
            const result = check();
            expect(result.status).toBe(0);

            expect(result.output).toContain(
                state === 'untracked' ? 'untracked.txt' : 'outside.txt',
            );

            expect(result.output).toMatch(/scope[^\n]*warning/i);
        },
    );

    it('checks the destination of a rename too', () => {
        git('mv', 'frontend/src/existing.js', 'moved.js');
        const result = check();
        expect(result.status).toBe(0);

        expect(result.output).toContain('moved.js');

        expect(result.output).toMatch(/scope[^\n]*warning/i);
    });

    it('reports every outside path while ignoring git-ignored files', () => {
        write('.gitignore', '.calls\nignored.txt\n');
        commit('Ignore fixture output');
        write('outside.txt', 'changed\n');
        write('rogue.txt', 'untracked\n');
        write('ignored.txt', 'ignored\n');
        const result = check();
        expect(result.status).toBe(0);

        expect(result.output).toContain('outside.txt');

        expect(result.output).toContain('rogue.txt');

        expect(result.output).not.toContain('ignored.txt');

        expect(result.output).toMatch(/scope[^\n]*warning/i);
    });

    it.each([
        ['frontend/src/*', 'warning'],
        ['frontend/src/**', 'passed'],
    ])('uses git glob semantics for %s', (allowed, scope) => {
        // Allow the brief's own edit, so only the nested file decides the result.
        writeBrief([allowed, 'docs/sheet-build/briefs/0.2a.md']);
        commit('Set fixture scope');
        write('frontend/src/nested/file.js', 'new\n');
        const result = check();
        expect(result.status).toBe(0);

        expect(result.output).toMatch(new RegExp(`^Scope: ${scope}$`, 'm'));
    });

    it('uses the local milestone as the diff base in a repo without a remote', () => {
        git('switch', 'feature/sheet-m0');
        write('milestone-only.txt', 'milestone change\n');
        commit('Advance milestone');
        git('switch', 'step');
        git('merge', '--ff-only', 'feature/sheet-m0');
        write('frontend/src/existing.js', 'step change\n');
        const result = check();
        expect(result.status).toBe(0);

        expect(result.output).toMatch(/Size: 1 lines added\b/);
    });

    it('excludes merged milestone changes from scope and size when the local branch is stale', () => {
        write('frontend/src/existing.js', 'step change\n');
        commit('Step change');
        git('switch', '-c', 'upstream', 'feature/sheet-m0');
        write('backend/config/ci.rb', 'milestone change\n');
        commit('Advance milestone');
        git('update-ref', 'refs/remotes/origin/feature/sheet-m0', 'HEAD');
        git('switch', 'step');
        git('merge', '--no-edit', 'origin/feature/sheet-m0');

        const result = check();
        expect(result.output).toMatch(/Scope: passed\n/);

        expect(result.output).toMatch(/Size: 1 lines added\b/);

        expect(result.status).toBe(0);
    });
});

describe('check execution', () => {
    it('runs the accessibility check from frontend after the full frontend check', () => {
        write('frontend/src/existing.js', 'changed\n');
        const result = check();
        const full = `frontend full ${directory}/frontend`;
        const accessibility = `frontend accessibility ${directory}/frontend`;

        expect(result.calls).toContain(accessibility);

        expect(result.calls.indexOf(accessibility)).toBeGreaterThan(result.calls.indexOf(full));

        expect(result.output).toMatch(/^Frontend: passed\nAccessibility: passed$/m);

        expect(result.status).toBe(0);
    });

    it('fails the step when the accessibility check fails', () => {
        write('frontend/src/existing.js', 'changed\n');
        const result = check(['0.2a'], { ACCESSIBILITY_STATUS: '1' });

        expect(result.output).toMatch(/^Frontend: passed\nAccessibility: failed$/m);

        expect(result.status).not.toBe(0);
    });

    it('runs the sheet smoke test from frontend after the accessibility check', () => {
        write('frontend/src/existing.js', 'changed\n');
        const result = check();
        const accessibility = `frontend accessibility ${directory}/frontend`;
        const smoke = `frontend smoke ${directory}/frontend`;

        expect(result.calls.indexOf(smoke)).toBeGreaterThan(result.calls.indexOf(accessibility));

        expect(result.output).toMatch(/^Accessibility: passed\nSmoke test: passed$/m);

        expect(result.status).toBe(0);
    });

    it('fails the step when the smoke test fails, after running the accessibility check', () => {
        write('frontend/src/existing.js', 'changed\n');
        const result = check(['0.2a'], { SMOKE_STATUS: '1' });

        expect(result.output).toMatch(/^Accessibility: passed\nSmoke test: failed$/m);

        expect(result.status).not.toBe(0);
    });

    it('skips the accessibility check without frontend changes', () => {
        const result = check();

        expect(result.output).toMatch(
            /^Accessibility: skipped, no frontend changes\nSmoke test: skipped, no frontend changes$/m,
        );

        expect(result.calls).not.toContain('frontend accessibility');

        expect(result.calls).not.toContain('frontend smoke');

        expect(result.status).toBe(0);
    });

    it('skips the accessibility check in quick mode with a frontend change', () => {
        write('frontend/src/existing.js', 'changed\n');
        const result = check(['0.2a', '--quick']);

        expect(result.output).toMatch(
            /^Accessibility: skipped, quick mode\nSmoke test: skipped, quick mode$/m,
        );

        expect(result.calls).not.toContain('frontend accessibility');

        expect(result.calls).not.toContain('frontend smoke');

        expect(result.status).toBe(0);
    });

    it('builds the web app once for check:a11y and check:smoke and removes the temp directory', () => {
        write(
            'frontend/scripts/web-build.js',
            `
const { appendFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const dir = process.argv[2];
appendFileSync(process.env.CALLS, 'web-build ' + dir + '\\n');
writeFileSync(path.join(dir, 'index.html'), 'built');
process.exit(Number(process.env.WEB_BUILD_STATUS || 0));
`,
        );
        write(
            'frontend/check.cjs',
            `
const { appendFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const check = process.argv[2];
const dir = process.env.WEB_BUILD_DIR || '';
const ready = dir ? existsSync(path.join(dir, 'index.html')) : false;
appendFileSync(process.env.CALLS, 'frontend ' + check + ' ' + dir + ' ' + ready + '\\n');
process.exit(0);
`,
        );
        commit('Add shared web build fixture');
        write('frontend/src/existing.js', 'changed\n');

        const result = check();
        expect(result.status).toBe(0);

        const buildLines = result.calls.split('\n').filter((line) => line.startsWith('web-build '));
        expect(buildLines).toHaveLength(1);

        const buildDir = buildLines[0].slice('web-build '.length);
        expect(result.calls).toContain(`frontend accessibility ${buildDir} true`);

        expect(result.calls).toContain(`frontend smoke ${buildDir} true`);

        expect(existsSync(buildDir)).toBe(false);
    });

    it('fails both browser checks without running them when the shared web build fails', () => {
        write(
            'frontend/scripts/web-build.js',
            `
const { appendFileSync } = require('node:fs');
appendFileSync(process.env.CALLS, 'web-build ' + process.argv[2] + '\\n');
process.exit(1);
`,
        );
        commit('Add failing web build fixture');
        write('frontend/src/existing.js', 'changed\n');

        const result = check();
        expect(result.status).not.toBe(0);

        expect(result.output).toMatch(/^Accessibility: failed\nSmoke test: failed$/m);

        expect(result.calls).not.toContain('frontend accessibility');

        expect(result.calls).not.toContain('frontend smoke');

        const buildDir = result.calls.match(/^web-build (.+)$/m)[1];
        expect(existsSync(buildDir)).toBe(false);
    });

    it.each([
        ['--quick', '0.2a'],
        ['0.2a', '--quick'],
    ])('runs the quick frontend check with arguments %j', (...args) => {
        writeBrief(['**']);
        commit('Allow fixture changes');
        write('backend/change.rb', 'change\n');
        const result = check(args);
        expect(result.status).toBe(0);

        expect(result.calls).toContain(`frontend quick ${directory}/frontend`);

        expect(result.calls).not.toContain('frontend full');

        expect(result.calls).not.toContain('docker ');

        expect(result.calls).not.toContain(`backend ${directory}/backend`);

        expect(result.output).toMatch(/backend[^\n]*skipped/i);

        expect(result.output).toMatch(/backend[^\n]*quick/i);
    });

    it('fails when the frontend fails', () => {
        const result = check(['0.2a'], { FRONTEND_STATUS: '1' });
        expect(result.status).not.toBe(0);

        expect(result.output).toMatch(/frontend[^\n]*failed/i);
    });

    it('starts postgres at the root before running backend CI in its pinned folder', () => {
        writeBrief(['**']);
        commit('Allow backend');
        write('backend/change.rb', 'change\n');
        const result = check();
        expect(result.status).toBe(0);

        expect(result.calls).toContain(`docker compose up -d --wait postgres ${directory}`);

        expect(result.calls).toContain(`mise exec -- bin/ci ${directory}/backend`);

        expect(result.calls).toContain(`backend ${directory}/backend`);

        expect(result.calls.indexOf('frontend full')).toBeLessThan(result.calls.indexOf('docker '));

        expect(result.calls.indexOf('docker ')).toBeLessThan(
            result.calls.indexOf(`backend ${directory}`),
        );

        expect(result.output).toMatch(/backend[^\n]*passed/i);
    });

    it('skips backend CI when no backend path changed', () => {
        const result = check();
        expect(result.status).toBe(0);

        expect(result.calls).not.toContain('docker ');

        expect(result.calls).not.toContain(`backend ${directory}/backend`);
    });

    it('fails when backend CI fails', () => {
        writeBrief(['**']);
        commit('Allow backend');
        write('backend/change.rb', 'change\n');
        const result = check(['0.2a'], { BACKEND_STATUS: '1' });
        expect(result.status).not.toBe(0);

        expect(result.output).toMatch(/backend[^\n]*failed/i);
    });

    it('runs all parts and prints their results after earlier failures', () => {
        write('backend/change.rb', 'outside the allowed paths\n');
        const result = check(['0.2a'], { FRONTEND_STATUS: '1', BACKEND_STATUS: '1' });
        expect(result.status).not.toBe(0);

        expect(result.output).toContain('backend/change.rb');

        expect(result.calls).toContain('frontend full');

        expect(result.calls).toContain(`backend ${directory}/backend`);

        expect(result.output).toMatch(/scope[^\n]*warning/i);

        expect(result.output).toMatch(/frontend[^\n]*failed/i);

        expect(result.output).toMatch(/backend[^\n]*failed/i);

        expect(result.output).toMatch(/Size:/);
    });

    it('fails on a missing brief before running any checks', () => {
        rmSync(path.join(directory, 'docs/sheet-build/briefs/0.2a.md'));
        const result = check();
        expect(result.status).not.toBe(0);

        expect(result.output).toContain('docs/sheet-build/briefs/0.2a.md');

        expect(result.calls).toBe('');
    });
});

describe('added line reporting', () => {
    it('counts committed, staged, unstaged and untracked additions with the documented exclusions', () => {
        writeBrief(['**'], 2);
        commit('Allow size fixtures');
        write('frontend/src/committed.js', 'one\n');
        commit('Committed addition');
        write('frontend/src/existing.js', 'original\ntwo\n');
        git('add', 'frontend/src/existing.js');
        write('frontend/src/existing.js', 'original\ntwo\nthree\n');
        write('frontend/src/untracked.js', 'four\nfive\nsix\n');
        for (const name of [
            'frontend/src/example.test.js',
            'frontend/src/example.spec.js',
            'frontend/src/__tests__/example.js',
            'frontend/src/__snapshots__/example.snap',
            'backend/test/example_test.rb',
            'docs/example.md',
            'frontend/package-lock.json',
            'backend/Gemfile.lock',
        ])
            write(name, 'excluded\n'.repeat(10));
        rmSync(path.join(directory, 'outside.txt'));
        const result = check();
        expect(result.status).toBe(0);

        expect(result.output).toMatch(/Size: 6 lines added\b/);

        expect(result.output).toMatch(/brief expects about 2\b/i);
    });

    it('reports when the brief gives no expected size', () => {
        writeBrief(['**'], null);
        commit('Omit size estimate');
        const result = check();
        expect(result.status).toBe(0);

        expect(result.output).toMatch(/no expected size/i);
    });
});

describe('whole milestone checks', () => {
    it('checks every layer even with an empty diff and retains failure evidence', () => {
        const result = check([], { SMOKE_STATUS: '1' }, 'check-milestone');
        expect(result.status).toBe(1);

        for (const phase of [
            'frontend full',
            'frontend accessibility',
            'frontend smoke',
            'backend ',
        ]) {
            expect(result.calls).toContain(phase);
        }

        const report = readFileSync(result.output.match(/^Report: (.+)$/m)[1], 'utf8');
        expect(report).toContain(`Commit: ${git('rev-parse', 'HEAD').trim()}`);

        expect(report).toContain('Base: main');

        expect(report).toContain('Smoke test: failed');

        expect(report).toMatch(/Result: failed in \d+s/);

        expect(git('status', '--porcelain')).toBe('');
    });

    it('refuses to certify an uncommitted tree', () => {
        write('outside.txt', 'changed');
        const result = check([], {}, 'check-milestone');
        expect(result.status).not.toBe(0);

        expect(result.calls).toBe('');
    });
});
