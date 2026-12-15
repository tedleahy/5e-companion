// cspell:words NOSYSTEM esac statev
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
const { DatabaseSync } = require('node:sqlite');

const repository = path.resolve(__dirname, '../..');
const id = '0.2b';
const title = 'The next-step script';
const milestone = 'feature/sheet-m0';
const branch = 'sheet-m0/0.2b-next-step-script';
const sheet = 'docs/sheet-build';
const brief = `${sheet}/briefs/${id}.md`;
const handoff = `${sheet}/handoffs/${id}.md`;
const log = `${sheet}/log/${id}.md`;
const frontTest = 'frontend/scripts/fixture.test.js';
const backTest = 'backend/test/fixture_test.rb';
const oldTest = 'frontend/scripts/old.spec.js';
const approvalSubject = `docs(${id}): approve the brief`;
const testSubject = `test(${id}): add the failing tests`;
const repositoryUrl = 'https://github.example.com/team/fixture';
const pullRequest = `${repositoryUrl}/pull/42`;
let fixture;

beforeEach(() => {
    const root = mkdtempSync(path.join(tmpdir(), 'step-next-'));
    const home = path.join(root, 'home');
    const main = path.join(root, 'main');
    fixture = {
        root,
        home,
        main,
        worktree: path.join(root, 'step'),
        origin: path.join(root, 'origin.git'),
        env: {
            ...process.env,
            HOME: home,
            XDG_CONFIG_HOME: path.join(home, '.config'),
            GIT_CONFIG_NOSYSTEM: '1',
            GIT_ALLOW_PROTOCOL: 'file',
            PATH: `${path.join(root, 'stubs')}${path.delimiter}${process.env.PATH}`,
            FIXTURE_ROOT: root,
            CALLS: path.join(root, 'calls'),
        },
    };
    mkdirSync(home);

    runGit(['init', '--bare', fixture.origin], { cwd: root });
    runGit(['init', '-b', milestone, main], { cwd: root });
    runGit(['config', 'user.name', 'Step tests'], { cwd: main });
    runGit(['config', 'user.email', 'step-tests@example.com'], { cwd: main });

    installFixtures();
    runGit(
        [
            'add',
            '--',
            'bin/check-step',
            'bin/compare-frames',
            'frontend/package.json',
            'frontend/test.cjs',
            oldTest,
            'backend/bin/rails',
            ...copyStepFiles(),
        ],
        { cwd: main },
    );
    runGit(['commit', '-m', 'Fixture base'], { cwd: main, date: '2026-11-16T19:00:00Z' });
    runGit(['remote', 'add', 'origin', fixture.origin], { cwd: main });
    runGit(['push', 'origin', milestone], { cwd: main });
    // Keep the milestone free, so each closing test decides whether a worktree has it checked out.
    runGit(['switch', '-c', 'main'], { cwd: main });
    runGit(['worktree', 'add', '-b', branch, fixture.worktree, milestone], { cwd: main });
});

afterEach(() => {
    rmSync(fixture.root, { recursive: true, force: true });
});

function installFixtures() {
    writeFile(
        path.join(fixture.main, 'bin/check-step'),
        `#!/usr/bin/env bash
printf 'check-step %s %s\\n' "$*" "$PWD" >> "$CALLS"
printf '%s\\n' 'Scope: passed' "Frontend: \${CHECK_FRONTEND:-passed}" \\
    'Accessibility: passed' 'Backend: skipped, no backend changes' 'Size: 42 lines added.'
exit "\${CHECK_STATUS:-0}"
`,
        0o755,
    );
    writeFile(
        path.join(fixture.main, 'bin/compare-frames'),
        `#!/usr/bin/env bash
# Keep comparison diagnostics out of existing fixtures that exercise the gate alone.
[[ -f docs/sheet-build/frames.json ]] || exit 0
printf 'compare-frames %s %s\\n' "$*" "$PWD" >> "$CALLS"
if ! /usr/bin/jq -e --arg id "$1" '(.[$id] // []) | length > 0' docs/sheet-build/frames.json >/dev/null; then
    echo 'No frames to compare for this step.'
    exit 0
fi
if [[ "\${COMPARISON_STATUS:-0}" -ne 0 ]]; then
    echo 'Earlier comparison output'
    for ((line = 1; line <= 200; line++)); do
        printf 'Comparison error line %s\\n' "$line" >&2
    done
    exit "$COMPARISON_STATUS"
fi
`,
        0o755,
    );
    writeFile(
        path.join(fixture.main, 'frontend/package.json'),
        JSON.stringify({ scripts: { test: 'node test.cjs' } }),
    );
    writeFile(
        path.join(fixture.main, 'frontend/test.cjs'),
        `const { appendFileSync } = require('node:fs');
appendFileSync(process.env.CALLS, 'npm test ' + process.argv.slice(2).join(' ') + ' ' + process.cwd() + '\\n');
const status = Number(process.env.FRONT_TEST_STATUS ?? 1);
// Jest's summary line, which bin/step-next reads to tell a failing test from a run that never started.
process.stderr.write('Test Suites: 1 ' + (status === 0 ? 'passed' : 'failed') + ', 1 total\\n');
process.exit(status);
`,
    );
    writeFile(path.join(fixture.main, oldTest), '// Previous test\n');
    writeFile(
        path.join(fixture.main, 'backend/bin/rails'),
        `#!/usr/bin/env bash
printf 'rails %s %s\\n' "$*" "$PWD" >> "$CALLS"
exit "\${BACK_TEST_STATUS:-1}"
`,
        0o755,
    );
    stub(
        'mise',
        `shift 2
case "$PWD:$*" in
    "$FIXTURE_ROOT/step/frontend:npm test "*|"$FIXTURE_ROOT/step/backend:bin/rails test "*) exec "$@" ;;
esac
exit 98`,
    );
    stub('docker', '');
    stub('codex', 'exit 98');
    stub(
        'claude',
        `[[ "$*" == '-p /usage' ]] || exit 98
[[ -z "\${CLAUDE_USAGE_FAILS:-}" ]] || exit 1
printf '%s\\n' 'Current session: 25% used · 1h 1m of 5h' 'Current week (all models): 2% used · day 1 of 7'`,
    );
    stub(
        'gh',
        `set -eu
case "$1 $2" in
    "repo view") echo '${repositoryUrl}' ;;
    "pr list") if [[ -f "$FIXTURE_ROOT/pr-body" ]]; then echo '${pullRequest}'; fi ;;
    "pr create"|"pr edit")
        # The head must be on the local bare remote before the PR can be opened or described.
        git --git-dir="$FIXTURE_ROOT/origin.git" rev-parse "refs/heads/${branch}" > "$FIXTURE_ROOT/pushed-head"
        while [[ "$1" != --body-file ]]; do shift; done
        cp "$2" "$FIXTURE_ROOT/pr-body"
        echo '${pullRequest}' ;;
    "pr merge")
        git --git-dir="$FIXTURE_ROOT/origin.git" update-ref "refs/heads/${milestone}" "refs/heads/${branch}"
        # Deleting the remote branch makes the fetch that follows the merge fail.
        if [[ -n "\${MILESTONE_GONE:-}" ]]; then
            git --git-dir="$FIXTURE_ROOT/origin.git" update-ref -d "refs/heads/${milestone}"
        fi ;;
    *) exit 98 ;;
esac`,
    );
}

function stub(name, body) {
    writeFile(
        path.join(fixture.root, 'stubs', name),
        `#!/usr/bin/env bash
printf '${name} %s %s\\n' "$*" "$PWD" >> "$CALLS"
${body}
`,
        0o755,
    );
}

/** Copies the real script and templates into the fixture as they become available during the build. */
function copyStepFiles() {
    return [
        'bin/step-next',
        'bin/cursor-usage',
        `${sheet}/templates/tests-prompt.md`,
        `${sheet}/templates/build-prompt.md`,
        `${sheet}/templates/reviewer-prompt.md`,
    ].filter((file) => {
        const source = path.join(repository, file);
        if (!existsSync(source)) return false;
        const destination = path.join(fixture.main, file);
        mkdirSync(path.dirname(destination), { recursive: true });
        copyFileSync(source, destination);
        return true;
    });
}

function writeFile(file, content, mode) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content, { mode });
}

function write(file, content) {
    writeFile(path.join(fixture.worktree, file), content);
}

/** Runs fixture git commands, with an optional timestamp to make the usage windows predictable. */
function runGit(args, { cwd = fixture.worktree, date } = {}) {
    const result = spawnSync('git', args, {
        cwd,
        env: date
            ? { ...fixture.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
            : fixture.env,
        encoding: 'utf8',
    });
    if (result.status !== 0) throw new Error(result.stderr || String(result.error));
    return result.stdout.trim();
}

function git(...args) {
    return runGit(args);
}

function commit(subject, files, date) {
    git('add', '--', ...files);
    runGit(['commit', '-m', subject, '--', ...files], { date });
}

function writeBrief(implementer = 'Grok 4.7') {
    write(
        brief,
        `# Step ${id}: ${title}\n\nMilestone branch: ${milestone}     Step branch: ${branch}\nImplementer: ${implementer}     Depends on: none\n`,
    );
    commit('Fixture brief', [brief], '2026-11-16T19:10:00Z');
}

function recordTests(date) {
    write(frontTest, '// Failing fixture test\n');
    commit(testSubject, [frontTest], date);
    return git('rev-parse', 'HEAD');
}

function recordBuild(round = 1, date) {
    write(handoff, `## What changed\n\nBuilt round ${round}.\n\n## Checks\n\nChecks passed.\n`);
    commit(`Fixture build round ${round}`, [handoff], date);
}

function reviewPath(round) {
    return `${sheet}/reviews/${id}-round-${round}.md`;
}

function writeReview(round, findings) {
    const footer = findings === undefined ? '' : `\nOpen must-fix findings: ${findings}\n\n`;
    write(reviewPath(round), `# Review round ${round}\n\nFinding from round ${round}.\n${footer}`);
}

function recordReview(round, findings, date) {
    writeReview(round, findings);
    commit(`docs(${id}): record review round ${round}`, [reviewPath(round)], date);
}

function calls() {
    const file = path.join(fixture.root, 'calls');
    return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : [];
}

function pullRequestBody() {
    return readFileSync(path.join(fixture.root, 'pr-body'), 'utf8');
}

/** Runs the copied CLI from a subdirectory to exercise repository-root discovery. */
function next(args = [id], environment = {}) {
    const result = spawnSync('bash', [path.join(fixture.worktree, 'bin/step-next'), ...args], {
        cwd: path.join(fixture.worktree, 'frontend'),
        env: { ...fixture.env, ...environment },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 10000,
    });
    if (result.error) throw result.error;
    // A missing executable is the initial red state, including for tests that expect refusal.
    if (result.status === 127) throw new Error(result.stderr.trim());
    expect(calls().some((call) => call.startsWith('codex '))).toBe(false);
    return { status: result.status, output: result.stdout + result.stderr };
}

function expectStage(result, stage, model) {
    expect(result.status).toBe(0);

    expect(result.output.split('\n')[1]).toBe(`Next: ${stage}`);

    if (model) {
        expect(result.output).toContain(`Model: ${model}\n`);

        expect(result.output).toContain('Prompt:\n');
    } else {
        expect(result.output).not.toMatch(/^(?:Model|Prompt|Run):/m);
    }
}

function lastCommitFiles() {
    return git('diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD');
}

describe('brief approval and tests', () => {
    it('offers to write a missing brief on Opus 5.5', () => {
        const result = next();
        expectStage(result, 'brief', 'Opus 5.5');

        expect(result.output).toContain(
            `You are the brief stage of step ${id}. Follow docs/sheet-build/chain.md.`,
        );
    });

    it('asks for approval and records it in an empty commit before offering tests', () => {
        writeBrief();
        const before = next();
        expectStage(before, 'you');

        expect(before.output).toContain(`Step ${id}: ${title}\n`);

        expect(before.output).toMatch(/^Why:.*--approve/m);

        const head = git('rev-parse', 'HEAD');
        expectStage(next(['--approve', id]), 'tests', 'GPT-6.2 Sol');

        expect(git('log', '-1', '--format=%s')).toBe(approvalSubject);

        expect(git('rev-parse', 'HEAD^')).toBe(head);

        expect(lastCommitFiles()).toBe('');

        expectStage(next(), 'tests', 'GPT-6.2 Sol');
    });

    it('refuses approval while a file is staged', () => {
        writeBrief();
        write('notes.txt', 'Staged independently\n');
        git('add', '--', 'notes.txt');
        const head = git('rev-parse', 'HEAD');
        const result = next([id, '--approve']);
        expect(result.status).not.toBe(0);

        expect(result.output).toMatch(/stag/i);

        expect(git('rev-parse', 'HEAD')).toBe(head);

        expect(git('diff', '--cached', '--name-only')).toBe('notes.txt');
    });

    it('recognizes a test commit as approval on its own', () => {
        writeBrief();
        recordTests();
        expectStage(next(), 'build, round 1', 'Grok 4.7');
    });

    it('runs each new failing test and commits only the test changes', () => {
        writeBrief();
        expectStage(next([id, '--approve']), 'tests', 'GPT-6.2 Sol');
        write(frontTest, '// New frontend test\n');
        write(backTest, '# New backend test\n');
        rmSync(path.join(fixture.worktree, oldTest));
        write('notes.txt', 'Staged independently\n');
        git('add', '--', 'notes.txt');

        expectStage(next(), 'build, round 1', 'Grok 4.7');

        const front = `npm test --runTestsByPath scripts/fixture.test.js ${fixture.worktree}/frontend`;
        const back = `rails test test/fixture_test.rb ${fixture.worktree}/backend`;
        const docker = `docker compose up -d --wait postgres ${fixture.worktree}`;
        const recorded = calls();
        expect(recorded).toEqual(
            expect.arrayContaining([
                front,
                back,
                docker,
                `mise exec -- npm test -- --runTestsByPath scripts/fixture.test.js ${fixture.worktree}/frontend`,
                `mise exec -- bin/rails test test/fixture_test.rb ${fixture.worktree}/backend`,
            ]),
        );

        expect(recorded.indexOf(docker)).toBeLessThan(recorded.indexOf(back));

        expect(recorded.filter((call) => call.startsWith('npm test '))).toEqual([front]);

        expect(git('log', '-1', '--format=%s')).toBe(testSubject);

        expect(lastCommitFiles().split('\n')).toEqual([backTest, frontTest, oldTest]);

        expect(git('status', '--porcelain')).toBe('A  notes.txt');
    });

    it('sends a passing new test back to the test writer and commits nothing', () => {
        writeBrief();
        expectStage(next([id, '--approve']), 'tests', 'GPT-6.2 Sol');
        const head = git('rev-parse', 'HEAD');
        write(frontTest, '// New frontend test\n');
        const result = next([id], { FRONT_TEST_STATUS: '0' });
        expectStage(result, 'tests', 'GPT-6.2 Sol');

        expect(result.output).toContain(frontTest);

        expect(result.output).toMatch(/(?:should|must|need to) fail/i);

        expect(calls()).toContain(
            `npm test --runTestsByPath scripts/fixture.test.js ${fixture.worktree}/frontend`,
        );

        expect(git('rev-parse', 'HEAD')).toBe(head);
    });
});

describe('the build gate', () => {
    it('waits for a handoff committed after the test commit', () => {
        writeBrief();
        git('commit', '--allow-empty', '-m', approvalSubject);
        recordBuild();
        recordTests();
        expectStage(next(), 'build, round 1', 'Grok 4.7');

        expect(calls()).toEqual([]);
    });

    it('uses the full check and prepares the first review prompt', () => {
        writeBrief();
        recordTests();
        recordBuild();
        const result = next();
        expectStage(result, 'review, round 1', 'GPT-6.2 Sol');

        expect(calls()).toEqual([`check-step ${id} ${fixture.worktree}`]);

        expect(result.output).toContain(`Run: codex exec -s read-only -o ${reviewPath(1)}\n`);

        expect(result.output).toContain(milestone);

        expect(result.output).toContain(branch);

        expect(result.output).toContain('Scope: passed');

        expect(result.output).toContain('Frontend: passed');

        expect(result.output.split('Prompt:\n')[1]).toMatch(/^Accessibility: passed$/m);

        expect(result.output).toContain('Backend: skipped, no backend changes');

        expect(result.output).toContain('Size: 42 lines added.');

        expect(result.output.match(/\bNone\./g)).toHaveLength(2);
    });

    it('keeps the same build round after a failed check and includes its output verbatim', () => {
        writeBrief();
        recordTests();
        recordBuild();
        const result = next([id], {
            CHECK_STATUS: '1',
            CHECK_FRONTEND: 'failed (lint & spelling)',
        });
        expectStage(result, 'build, round 1', 'Grok 4.7');

        expect(result.output.split('Prompt:\n')[1]).toContain('Frontend: failed (lint & spelling)');
    });

    it('sends a dirty worktree back to build even when the check passes', () => {
        writeBrief();
        recordTests();
        recordBuild();
        write('notes.txt', 'Uncommitted\n');
        const result = next();
        expectStage(result, 'build, round 1', 'Grok 4.7');

        expect(calls()).toEqual([`check-step ${id} ${fixture.worktree}`]);

        expect(result.output.split('Prompt:\n')[1]).toContain('notes.txt');
    });

    it('names tests edited after the test commit and gives its hash', () => {
        writeBrief();
        const testCommit = recordTests();
        write(frontTest, '// Edited test\n');
        commit('Edit a test during build', [frontTest]);
        recordBuild();
        const result = next();
        expectStage(result, 'review, round 1', 'GPT-6.2 Sol');

        expect(result.output.split('Prompt:\n')[1]).toContain(frontTest);

        expect(result.output.split('Prompt:\n')[1]).toContain(testCommit);
    });
});

describe('comparison before review', () => {
    function recordComparisonFrames(stepId) {
        const frames = `${sheet}/frames.json`;
        write(
            frames,
            JSON.stringify({
                [stepId]: [
                    {
                        frame: '1',
                        mockup: 'character-list',
                        route: '/',
                        data: 'seeded',
                        viewport: '390x812',
                    },
                ],
            }),
        );
        commit('Set fixture comparison frames', [frames]);
    }

    it('runs the comparison after the passing gate and offers review round 1', () => {
        writeBrief();
        recordTests();
        recordComparisonFrames(id);
        recordBuild();
        const result = next();
        expect(calls()).toEqual([
            `check-step ${id} ${fixture.worktree}`,
            `compare-frames ${id} ${fixture.worktree}`,
        ]);

        expect(result.status).toBe(0);

        expect(result.output).toMatch(/^Next: review, round 1$/m);
    });

    it('returns to the same build round with comparison errors and preserves review round 1', () => {
        writeBrief();
        recordTests();
        recordComparisonFrames(id);
        recordBuild();
        const result = next([id], { COMPARISON_STATUS: '1' });
        expectStage(result, 'build, round 1', 'Grok 4.7');

        const prompt = result.output.split('Prompt:\n')[1];
        expect(prompt).toMatch(/comparison failed[^\n]*same round/i);

        const errors = prompt.match(/^Comparison error line \d+$/gm);
        expect(errors).toEqual(
            Array.from({ length: 200 }, (_, index) => `Comparison error line ${index + 1}`),
        );

        expect(prompt).not.toContain('Earlier comparison output');

        const retry = next();
        expect(retry.status).toBe(0);

        expect(retry.output).toMatch(/^Next: review, round 1$/m);
    });

    it('offers review round 1 and prints the skip message when the step has no frames', () => {
        writeBrief();
        recordTests();
        recordComparisonFrames('0.3');
        recordBuild();
        const result = next();
        expect(result.status).toBe(0);

        expect(result.output).toMatch(/^Next: review, round 1$/m);

        expect(result.output).toContain('No frames to compare for this step.');
    });
});

describe('finished reviews', () => {
    it('commits the pending review file on its own', () => {
        writeBrief();
        recordTests();
        recordBuild();
        writeReview(1, 0);
        write('notes.txt', 'Staged independently\n');
        git('add', '--', 'notes.txt');

        expectStage(next(), 'you');

        expect(git('log', '-1', '--format=%s')).toBe(`docs(${id}): record review round 1`);

        expect(lastCommitFiles()).toBe(reviewPath(1));

        expect(git('status', '--porcelain')).toBe('A  notes.txt');
    });

    it('asks the plan owner to close after a review with no must-fix findings', () => {
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1, 0);
        const result = next();
        expectStage(result, 'you');

        expect(result.output).toMatch(/^Why:.*--close/m);
    });

    it('opens a pull request when the step reaches the plan owner, then keeps it up to date', () => {
        writeBrief();
        recordTests();
        recordBuild();
        writeReview(1, 0);
        const result = next();
        expectStage(result, 'you');

        expect(result.output).toContain(`Pull request: ${pullRequest}\n`);

        const reviewedHead = git('rev-parse', 'HEAD');
        expect(git('ls-remote', 'origin', branch)).toContain(reviewedHead);

        const create = calls().find((call) => call.startsWith('gh pr create '));
        expect(create).toContain(
            `--base ${milestone} --head ${branch} --title Step ${id}: ${title}`,
        );

        expect(pullRequestBody()).toContain('Built round 1.');

        for (const file of [brief, handoff, reviewPath(1)]) {
            expect(pullRequestBody()).toContain(`${repositoryUrl}/blob/${reviewedHead}/${file}`);
        }

        // The log entry is written when the step closes.
        expect(pullRequestBody()).not.toContain(log);

        recordBuild(2);
        expect(next().output).toContain(`Pull request: ${pullRequest}\n`);

        expect(git('ls-remote', 'origin', branch)).toContain(git('rev-parse', 'HEAD'));

        expect(pullRequestBody()).toContain('Built round 2.');

        expect(calls().filter((call) => call.startsWith('gh pr create '))).toHaveLength(1);
    });

    it('goes back to the implementer after round 1 and includes that review in round 2', () => {
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1, 2);
        expectStage(next(), 'build, round 2', 'Grok 4.7');

        recordBuild(2);
        const result = next();
        expectStage(result, 'review, round 2', 'GPT-6.2 Sol');

        expect(result.output).toContain(`Run: codex exec -s read-only -o ${reviewPath(2)}\n`);

        expect(result.output.split('Prompt:\n')[1]).toContain('Finding from round 1.');
    });

    it.each([
        ['Grok 4.7', 'build, round 3 (escalation)'],
        ['Opus 5.5', 'you'],
    ])('routes a second review with open findings for %s', (implementer, stage) => {
        writeBrief(implementer);
        recordTests();
        recordBuild();
        recordReview(1, 2);
        recordBuild(2);
        recordReview(2, 1);
        const result = next();
        expectStage(result, stage, stage === 'you' ? undefined : 'Opus 5.5');

        if (stage === 'you') {
            expect(result.output).toMatch(/^Why:.*round.*must-fix/m);
        }

        expect(result.output.includes(`Pull request: ${pullRequest}`)).toBe(stage === 'you');
    });

    it('returns to the plan owner after round 3 with findings still open', () => {
        writeBrief();
        recordTests();
        for (const round of [1, 2, 3]) {
            recordBuild(round);
            recordReview(round, 1);
        }
        const result = next();
        expectStage(result, 'you');

        expect(result.output).toMatch(/^Why:.*round.*must-fix/m);
    });

    it('names a review whose must-fix count is missing', () => {
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1);
        const result = next();
        expectStage(result, 'you');

        expect(result.output).toMatch(/^Why:/m);

        expect(result.output).toContain(reviewPath(1));
    });
});

function writeUsageRecords() {
    const codexSession = (records) => [
        { type: 'session_meta', payload: { cwd: fixture.worktree } },
        ...records,
    ];
    const turn = (model) => ({ type: 'turn_context', payload: { model } });
    const tokens = (total, cached) => ({
        type: 'token_usage_record',
        payload: { usage: { total_tokens: total, cached_input_tokens: cached } },
    });
    const limits = (timestamp, rateLimits) => ({
        timestamp,
        type: 'event_msg',
        payload: { type: 'token_count', rate_limits: rateLimits },
    });
    const percentages = (window, week) => ({
        primary: { used_percent: window },
        secondary: { used_percent: week },
    });
    writeRecords(
        '.codex/sessions/2026/11/16/review.jsonl',
        codexSession([
            turn('gpt-6.2-sol'),
            tokens(300000, 190000),
            // Codex writes these as 6.0 and 1.0. JSON.stringify can't, so fractions check the rounding.
            limits('2026-11-16T21:02:00Z', percentages(5.6, 1.4)),
            turn('gpt-6.2-astra'),
            tokens(920, 100),
            limits('2026-11-16T21:03:00Z', null),
        ]),
    );
    writeRecords(
        '.codex/sessions/2026/11/16/tests.jsonl',
        codexSession([
            turn('gpt-6.2-sol'),
            tokens(10000, 10000),
            limits('2026-11-16T21:01:00Z', percentages(4, 0)),
        ]),
    );
    writeRecords('.codex/sessions/2026/11/16/other.jsonl', [
        { type: 'session_meta', payload: { cwd: fixture.main } },
        turn('gpt-6.2-sol'),
        tokens(500000, 0),
        limits('2026-11-16T21:04:00Z', percentages(80, 75)),
    ]);
    const claude = `.claude/projects/${fixture.worktree.replace(/[^a-zA-Z0-9]/g, '-')}`;
    const message = {
        type: 'assistant',
        message: {
            id: 'message-1',
            model: 'claude-opus-5-5',
            usage: {
                input_tokens: 60000,
                cache_creation_input_tokens: 20000,
                cache_read_input_tokens: 1100000,
                output_tokens: 20000,
            },
        },
    };
    writeRecords(`${claude}/brief.jsonl`, [message]);
    writeRecords(`${claude}/nested/repeat.jsonl`, [
        message,
        {
            type: 'assistant',
            message: {
                id: 'message-2',
                model: 'claude-opus-5-5',
                usage: {
                    input_tokens: 110000,
                    cache_creation_input_tokens: 10000,
                    cache_read_input_tokens: 100000,
                    output_tokens: 80000,
                },
            },
        },
    ]);
}

function writeRecords(file, records) {
    writeFile(path.join(fixture.home, file), records.map(JSON.stringify).join('\n') + '\n');
}

/**
 * Writes T3's record of one Cursor thread in the step's worktree and one in another folder, with a
 * usage cache covering both. Each request is model, session, uncached, cached, written and output.
 * @param fetched - When T3 last fetched the account's usage. The step's thread ended at 20:42.
 */
function writeCursorUsage(fetched) {
    const data = path.join(fixture.home, '.t3/userdata');
    mkdirSync(data, { recursive: true });
    const database = new DatabaseSync(path.join(data, 'statev2.sqlite'));
    database.exec(`
        CREATE TABLE orchestration_v2_projection_threads (thread_id, payload_json);
        CREATE TABLE orchestration_v2_projection_provider_threads
            (provider_thread_id, thread_id, driver, payload_json);
        CREATE TABLE orchestration_v2_projection_provider_turns (provider_thread_id, completed_at);
    `);
    for (const [name, worktreePath] of [
        ['step', fixture.worktree],
        ['other', fixture.main],
    ]) {
        database
            .prepare('INSERT INTO orchestration_v2_projection_threads VALUES (?, ?)')
            .run(name, JSON.stringify({ worktreePath }));
        database
            .prepare('INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?, ?, ?)')
            .run(
                name,
                name,
                'cursor',
                JSON.stringify({ nativeThreadRef: { nativeId: `agent-${name}` } }),
            );
        database
            .prepare('INSERT INTO orchestration_v2_projection_provider_turns VALUES (?, ?)')
            .run(name, '2026-11-16T20:42:00.000Z');
    }
    database.close();
    const at = Date.parse('2026-11-16T19:20:00Z');
    writeFile(
        path.join(data, 'usage-cursor-account-cache-v1.json'),
        JSON.stringify({
            strings: ['grok-4.7-high-fast', 'agent-step', 'agent-other'],
            accounts: {
                'auth.json': {
                    untilMs: Date.parse(fetched),
                    records: [
                        [at, 0, 1, 100000, 1200000, 0, 100000, 0.5, ''],
                        [at, 0, 1, 10000, 80000, 5000, 5000, 0.1, ''],
                        [at, 0, 2, 0, 9000000, 0, 0, 0.9, ''],
                    ],
                },
            },
        }),
    );
}

function writeLog() {
    write(
        log,
        'Approved by the plan owner.\nCodex usage when it reached you: TBD\nClaude usage at closing: TBD\nAgent tokens: TBD\n',
    );
}

describe('closing an approved step', () => {
    it('logs usage, pushes and merges the PR, and removes only the remote step branch', () => {
        writeBrief();
        recordTests('2026-11-16T19:20:00Z');
        recordBuild(1, '2026-11-16T19:56:00Z');
        recordReview(1, 1, '2026-11-16T19:59:00Z');
        recordBuild(2, '2026-11-16T20:42:00Z');
        recordReview(2, 0, '2026-11-16T20:46:00Z');
        const reviewedHead = git('rev-parse', 'HEAD');
        writeUsageRecords();
        writeLog();

        const result = next([id, '--close']);
        expect(result.status).toBe(0);

        expect(result.output).toContain(pullRequest);

        const mainGit = (...args) => runGit(args, { cwd: fixture.main });
        const pushedHead = readFileSync(path.join(fixture.root, 'pushed-head'), 'utf8').trim();
        expect(mainGit('log', '-1', '--format=%s', pushedHead)).toBe(`docs(${id}): log the step`);

        expect(mainGit('rev-parse', `${pushedHead}^`)).toBe(reviewedHead);

        expect(mainGit('diff-tree', '--no-commit-id', '--name-only', '-r', pushedHead)).toBe(log);

        expect(mainGit('show', `${pushedHead}:${log}`).split('\n')).toEqual([
            'Approved by the plan owner.',
            'Codex usage when it reached you: 6% window, 1% week',
            'Claude usage at closing: 25% window, 2% week',
            "Agent tokens: claude-opus-5-5 1.5M (1.2M cached); gpt-6.2-astra 920 (100 cached); gpt-6.2-sol 310k (200k cached); grok-4.7 not recorded, to come from Cursor's usage export for build round 1 (16 Nov 19:20-19:56 UTC), build round 2 (16 Nov 19:59-20:42 UTC)",
        ]);

        const create = calls().find((call) => call.startsWith('gh pr create '));
        expect(create).toContain(`--base ${milestone}`);

        expect(create).toContain(`--head ${branch}`);

        expect(create).toContain(`--title Step ${id}: ${title}`);

        expect(calls()).toContain(
            `gh pr merge ${pullRequest} --merge --match-head-commit ${pushedHead} ${fixture.worktree}`,
        );

        const body = pullRequestBody();
        expect(body).toContain('Built round 2.');

        for (const file of [brief, handoff, reviewPath(1), reviewPath(2), log]) {
            expect(body).toContain(`${repositoryUrl}/blob/${pushedHead}/${file}`);
        }

        // T3 can't reopen the step's thread without this folder.
        expect(git('rev-parse', '--abbrev-ref', 'HEAD')).toBe(branch);

        expect(git('rev-parse', 'HEAD')).toBe(pushedHead);

        expect(mainGit('ls-remote', '--heads', 'origin', branch)).toBe('');
    });

    it('merges the pull request that is already open, with the log entry in it', () => {
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1, 0);
        expectStage(next(), 'you');
        writeLog();

        const result = next([id, '--close']);
        expect(result.status).toBe(0);

        expect(calls().filter((call) => call.startsWith('gh pr create '))).toHaveLength(1);

        const pushedHead = readFileSync(path.join(fixture.root, 'pushed-head'), 'utf8').trim();
        expect(pullRequestBody()).toContain(`${repositoryUrl}/blob/${pushedHead}/${log}`);

        expect(calls().some((call) => call.startsWith(`gh pr merge ${pullRequest} `))).toBe(true);
    });

    it.each([
        ['is up to date', '2026-11-16T21:00:00Z', /grok-4\.7-high-fast 1\.5M \(1\.3M cached\)$/m],
        [
            "misses the step's last run",
            '2026-11-16T20:00:00Z',
            /grok-4\.7 not recorded, to come from/,
        ],
    ])("logs Grok's tokens when T3's copy of Cursor's usage %s", (_case, fetched, expected) => {
        writeBrief();
        recordTests('2026-11-16T19:20:00Z');
        recordBuild(1, '2026-11-16T20:42:00Z');
        recordReview(1, 0, '2026-11-16T20:46:00Z');
        writeCursorUsage(fetched);
        writeLog();

        expect(next([id, '--close']).status).toBe(0);

        const pushedHead = readFileSync(path.join(fixture.root, 'pushed-head'), 'utf8').trim();
        expect(runGit(['show', `${pushedHead}:${log}`], { cwd: fixture.main })).toMatch(expected);
    });

    it("closes without Claude's usage when its command fails", () => {
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1, 0);
        writeLog();

        const result = next([id, '--close'], { CLAUDE_USAGE_FAILS: '1' });
        expect(result.status).toBe(0);

        const pushedHead = readFileSync(path.join(fixture.root, 'pushed-head'), 'utf8').trim();
        expect(runGit(['show', `${pushedHead}:${log}`], { cwd: fixture.main })).toContain(
            'Claude usage at closing: not recorded',
        );
    });

    it.each([
        ['checked out in a clean worktree', { checkedOut: true }, true],
        ['checked out with a file in the way', { checkedOut: true, blocked: true }, false],
        ['not checked out and has diverged', { diverged: true }, false],
        ['impossible to fetch', { env: { MILESTONE_GONE: '1' } }, false],
    ])('merges and finishes closing when the milestone is %s', (_case, setup, updated) => {
        const checkout = path.join(fixture.root, 'milestone');
        const mainGit = (...args) => runGit(args, { cwd: fixture.main });
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1, 0);
        writeLog();
        if (setup.checkedOut || setup.diverged) mainGit('worktree', 'add', checkout, milestone);
        // The merge adds the log entry, so an untracked file in its place blocks the update.
        if (setup.blocked) writeFile(path.join(checkout, log), 'In the way\n');
        if (setup.diverged) {
            runGit(['commit', '--allow-empty', '-m', 'Local only'], { cwd: checkout });
            mainGit('worktree', 'remove', checkout);
        }
        const before = mainGit('rev-parse', milestone);

        const result = next([id, '--close'], setup.env);
        expect(result.status).toBe(0);

        expect(result.output).toContain(pullRequest);

        const pushedHead = readFileSync(path.join(fixture.root, 'pushed-head'), 'utf8').trim();
        expect(mainGit('rev-parse', milestone)).toBe(updated ? pushedHead : before);

        expect(result.output.includes(`Could not update the local ${milestone}`)).toBe(!updated);

        expect(mainGit('ls-remote', '--heads', 'origin', branch)).toBe('');
    });

    it.each([
        ['removes a closed and merged', {}, true],
        ['keeps an unmerged', { unmerged: true }, false],
        ['keeps a still open', { subject: 'docs(0.2a): record review round 1' }, false],
        ['keeps a closed but dirty', { dirty: true }, false],
    ])('%s earlier step worktree', (_case, setup, removed) => {
        const earlier = path.join(fixture.root, 'earlier step');
        const earlierBranch = 'sheet-m0/0.2a-earlier-step';
        const mainGit = (...args) => runGit(args, { cwd: fixture.main });
        mainGit('worktree', 'add', '-b', earlierBranch, earlier, milestone);
        runGit(['commit', '--allow-empty', '-m', setup.subject ?? 'docs(0.2a): log the step'], {
            cwd: earlier,
        });
        // Pushing a step branch leaves a remote ref behind, which must not count as a merge.
        mainGit('push', 'origin', earlierBranch);
        if (!setup.unmerged) {
            mainGit('push', 'origin', `${earlierBranch}:${milestone}`);
            git('merge', '--ff-only', earlierBranch);
        }
        if (setup.dirty) writeFile(path.join(earlier, 'notes.txt'), 'Keep me\n');
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1, 0);
        writeLog();

        const result = next([id, '--close']);
        expect(result.status).toBe(0);

        expect(existsSync(earlier)).toBe(!removed);

        expect(mainGit('branch', '--list', earlierBranch) === '').toBe(removed);

        expect(result.output.includes(`Could not clean up ${earlier}`)).toBe(Boolean(setup.dirty));

        expect(existsSync(fixture.worktree)).toBe(true);
    });

    it.each([[[id]], [[id, '--close']]])('does nothing more for a closed step: %j', (args) => {
        writeBrief();
        recordTests();
        recordBuild();
        recordReview(1, 0);
        writeLog();
        expect(next([id, '--close']).status).toBe(0);

        const head = git('rev-parse', 'HEAD');
        const before = calls();
        const result = next(args);
        expect(result.status).not.toBe(0);

        expect(result.output).toContain(`The step on ${branch} is already closed.`);

        expect(git('rev-parse', 'HEAD')).toBe(head);

        expect(calls()).toEqual(before);
    });

    it.each(['log entry', 'finished review'])('refuses to close without a %s', (missing) => {
        writeBrief();
        recordTests();
        recordBuild();
        if (missing === 'log entry') recordReview(1, 0);
        else writeLog();
        const head = git('rev-parse', 'HEAD');
        const result = next(['--close', id]);
        expect(result.status).not.toBe(0);

        expect(result.output).toMatch(missing === 'log entry' ? /log/i : /review|owner|close/i);

        expect(git('rev-parse', 'HEAD')).toBe(head);

        expect(git('ls-remote', '--heads', 'origin', branch)).toBe('');

        expect(calls().filter((call) => call.startsWith('gh '))).toEqual([]);
    });
});
