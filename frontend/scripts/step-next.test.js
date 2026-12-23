// cspell:words NOSYSTEM esac varint statev worktrees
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
const defaultBuilder = 'Opus 5.6 on Claude, high effort';
const defaultReviewer = 'GPT-6.3 Astra on Codex, medium effort';
const title = 'The next-step script';
const milestone = 'feature/sheet-m0';
const branch = 'sheet-m0/0.2b-next-step-script';
const sheet = 'docs/sheet-build';
const brief = `${sheet}/briefs/${id}.md`;
const handoff = `${sheet}/handoffs/${id}.md`;
const log = `${sheet}/log/${id}.md`;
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
            'backend/.gitkeep',
            'bin/check-step',
            'bin/compare-frames',
            'frontend/package.json',
            ...copyStepFiles(),
        ],
        { cwd: main },
    );
    runGit(['commit', '-m', 'Fixture base'], { cwd: main });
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
    'Accessibility: passed' 'Smoke test: passed' 'Backend: skipped, no backend changes' \\
    'Size: 42 lines added.'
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
    writeFile(path.join(fixture.main, 'frontend/package.json'), '{}');
    writeFile(path.join(fixture.main, 'backend/.gitkeep'), '');
    stub(
        'mise',
        `[[ "$#" -eq 7 && "$*" == 'exec -- bundle exec ruby script/drop_worktree_test_databases.rb '* ]] || exit 98
[[ ! -e "$7" && -z "\${DATABASE_URL:-}" ]] || exit 98
exit "\${DROP_DATABASES_STATUS:-0}"
`,
    );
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
        [[ -z "\${PR_MERGE_FAILS:-}" ]] || exit 1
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
        'bin/sheet-records.sh',
        'bin/antigravity-usage',
        `${sheet}/templates/build-prompt.md`,
        `${sheet}/templates/reviewer-prompt.md`,
        `${sheet}/templates/fix-prompt.md`,
        `${sheet}/templates/fix-check-prompt.md`,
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

function runGit(args, { cwd = fixture.worktree } = {}) {
    const result = spawnSync('git', args, {
        cwd,
        env: fixture.env,
        encoding: 'utf8',
    });
    if (result.status !== 0) throw new Error(result.stderr || String(result.error));
    return result.stdout.trim();
}

function git(...args) {
    return runGit(args);
}

function commit(subject, files) {
    git('add', '--', ...files);
    git('commit', '-m', subject, '--', ...files);
}

// Existing briefs keep the pair they recorded even after the launch defaults change.
function writeBrief(implementer = 'Opus 5.5', reviewer = 'GPT-6.2 Sol') {
    write(
        brief,
        `# Step ${id}: ${title}\n\nMilestone branch: ${milestone}     Step branch: ${branch}\nImplementer: ${implementer}\nReviewer: ${reviewer}\nDepends on: none\n`,
    );
    commit('Fixture brief', [brief]);
}

function recordBuild(round = 1) {
    write(
        handoff,
        `# Handoff\n\n## Context\n\nPlayers need the sheet.\n\n## Changes\n\nBuilt round ${round}.\n\n## Choices the plan left open\n\nChose a dash.\n\n## Verification\n\nOpened the sheet.\n\n## Checks\n\nChecks passed.\n`,
    );
    commit(`Fixture build round ${round}`, [handoff]);
}

function reviewPath(round) {
    return `${sheet}/reviews/${id}-round-${round}.md`;
}

function writeReview(round, findings) {
    const footer = findings === undefined ? '' : `\nOpen must-fix findings: ${findings}\n\n`;
    write(
        reviewPath(round),
        `# Review round ${round}\n\n## Questions for you\n\nNone.\n\n## Findings\n\nFinding from round ${round}.\n${footer}`,
    );
}

function recordReview(round, findings) {
    writeReview(round, findings);
    commit(`docs(${id}): record review round ${round}`, [reviewPath(round)]);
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
    expect(calls().some((call) => call.startsWith('codex '))).toBe(false);
    return { status: result.status, output: result.stdout + result.stderr };
}

/**
 * Checks the stage the script printed, and for an agent's stage, its model and thread.
 * @param result - What `next` returned.
 * @param stage - The expected `Next:` value.
 * @param model - The expected model, or nothing when the stage is the plan owner's.
 */
function expectStage(result, stage, model) {
    expect(result.status).toBe(0);

    expect(result.output.split('\n')[1]).toBe(`Next: ${stage}`);

    if (model) {
        const thread = stage === 'build' || stage === 'fixes' ? 'build' : 'review';
        expect(result.output).toContain(`Model: ${model}\nThread: Step ${id} ${thread}\nPrompt:\n`);
    } else {
        expect(result.output).not.toMatch(/^(?:Model|Thread|Prompt):/m);
    }
}

function promptOf(result) {
    return result.output.split('Prompt:\n')[1];
}

function lastCommitFiles() {
    return git('diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD');
}

describe('the build', () => {
    it.each(['B5a', 'F2', '1.9', '2.0b'])('offers the default pair for new step %s', (step) => {
        const result = next([step]);
        expect(result.status).toBe(0);

        expect(result.output).toContain(
            `Step ${step}\nNext: build\nModel: ${defaultBuilder}\nThread: Step ${step} build\nPrompt:\n`,
        );

        expect(promptOf(result)).toContain(
            `Implementer: ${defaultBuilder}\nReviewer: ${defaultReviewer}\n`,
        );

        expect(promptOf(result)).toContain(`${sheet}/briefs/${step}.md`);

        expect(result.output).not.toMatch(/<(?:id|r|milestone|step-branch|round-start)>/);
    });

    it('waits for a handoff committed after the brief', () => {
        recordBuild();
        writeBrief();
        expectStage(next(), 'build', 'Opus 5.5');

        expect(calls()).toEqual([]);
    });

    it('offers a named implementer and keeps the default reviewer', () => {
        const result = next(['F2', '--implementer', 'Gemini 4 Neon on Cursor']);
        expect(result.status).toBe(0);

        expect(result.output).toContain('Model: Gemini 4 Neon on Cursor\nThread: Step F2 build\n');

        expect(promptOf(result)).toContain('Implementer: Gemini 4 Neon on Cursor');

        expect(promptOf(result)).toContain(`Reviewer: ${defaultReviewer}`);
    });

    it('keeps the default reviewer on backend steps too', () => {
        const result = next(['B5a', '--implementer', 'Gemini 4 Neon']);
        expect(result.status).toBe(0);

        expect(result.output).toContain('Model: Gemini 4 Neon\nThread: Step B5a build\n');

        expect(result.output).not.toContain('Provider:');

        expect(promptOf(result)).toContain(`Reviewer: ${defaultReviewer}`);
    });

    it('tells the builder where a named reviewer runs', () => {
        const result = next(['F2', '--reviewer', 'Gemini 4 Neon on Cursor']);
        expect(result.status).toBe(0);

        expect(result.output).toContain(`Model: ${defaultBuilder}\nThread: Step F2 build\n`);

        expect(promptOf(result)).toContain('Reviewer: Gemini 4 Neon on Cursor');
    });

    it.each([
        ['F2', 'GPT-6.3 Astra', defaultBuilder],
        ['F2', 'GPT-6.3 Astra on Cursor', defaultBuilder],
        ['B5a', 'GPT-6.3 Astra, high effort', defaultBuilder],
    ])('swaps the pair when step %s is built by %s', (step, implementer, reviewer) => {
        const result = next([step, '--implementer', implementer]);
        expect(result.status).toBe(0);

        expect(promptOf(result)).toContain(`Implementer: ${implementer}\nReviewer: ${reviewer}\n`);
    });

    it.each([
        [['--reviewer', 'Opus 5.6']],
        [['--implementer', 'Gemini 4 Neon on Cursor', '--reviewer', 'Gemini 4 Neon']],
    ])('refuses a model reviewing its own work: %j', (flags) => {
        const result = next(['F2', ...flags]);
        expect(result.status).not.toBe(0);

        expect(result.output).toContain("can't review its own work");
    });

    it('refuses a brief changed so that a model reviews its own work', () => {
        writeBrief('GPT-6.2 Sol on Cursor', 'GPT-6.2 Sol');
        const result = next();
        expect(result.status).not.toBe(0);

        expect(result.output).toContain("can't review its own work");
    });

    it('gives the model lines only to a builder who has no brief yet', () => {
        expect(promptOf(next())).toContain('Copy these lines into the brief exactly');

        writeBrief();
        expect(promptOf(next())).not.toContain('Copy these lines into the brief exactly');
    });

    it('follows a brief whose implementer changed partway through', () => {
        writeBrief();
        recordBuild();
        recordReview(1, 1);
        writeBrief('Gemini 4 Neon on Cursor', 'GPT-6.2 Sol');
        expectStage(next(), 'fixes', 'Gemini 4 Neon on Cursor');
    });

    it('asks for a reviewer when the brief names someone outside the usual pair', () => {
        writeBrief('Gemini 4 Neon', '');
        const result = next();
        expect(result.status).not.toBe(0);

        expect(result.output).toContain('needs an Implementer line and a Reviewer line');
    });

    it('follows a brief that names its own implementer, reviewer and provider', () => {
        writeBrief('Gemini 4 Neon on Cursor', 'GPT-6.2 Sol');
        const build = next();
        expect(build.status).toBe(0);

        expect(build.output).toContain('Model: Gemini 4 Neon on Cursor\nThread: Step 0.2b build\n');

        recordBuild();
        const review = next();
        expectStage(review, 'review', 'GPT-6.2 Sol');

        expect(review.output).not.toContain('Provider:');
    });

    it('refuses a command that names someone other than the brief', () => {
        writeBrief('Opus 5.5', 'GPT-6.2 Sol');
        const result = next([id, '--implementer', 'Gemini 4 Neon']);
        expect(result.status).not.toBe(0);

        expect(result.output).toContain('already recorded in');
    });

    it.each([
        [defaultBuilder, defaultReviewer],
        ['Opus 5.5', 'GPT-6.2 Sol'],
        ['GPT-6.2 Sol', 'Opus 5.5'],
    ])('checks what %s built, then offers the review to %s', (implementer, reviewer) => {
        writeBrief(implementer, reviewer);
        recordBuild();
        const result = next();
        expectStage(result, 'review', reviewer);

        expect(calls()).toEqual([`check-step ${id} ${fixture.worktree}`]);

        const prompt = promptOf(result);
        expect(prompt).toContain(`git diff origin/${milestone}...${branch}`);

        expect(prompt).toContain(reviewPath(1));

        expect(prompt).toContain(
            'Scope: passed\nFrontend: passed\nAccessibility: passed\nSmoke test: passed\nBackend: skipped, no backend changes\nSize: 42 lines added.',
        );

        expect(prompt).toMatch(/Changes to the brief[^\n]*\n\nNone\.\n$/);
    });

    it('uses the local milestone for the review diff when there is no remote', () => {
        git('remote', 'remove', 'origin');
        writeBrief();
        recordBuild();

        const result = next();
        expectStage(result, 'review', 'GPT-6.2 Sol');

        expect(promptOf(result)).toContain(`git diff ${milestone}...${branch}`);
    });

    it('starts the review at the step changes after a newer milestone was merged in', () => {
        git('switch', '-c', 'upstream', milestone);
        writeBrief();
        git('push', 'origin', `HEAD:${milestone}`);
        git('switch', branch);
        git('merge', '--ff-only', `origin/${milestone}`);
        write(brief, `${readFileSync(path.join(fixture.worktree, brief), 'utf8')}\nStep detail.\n`);
        commit('Start step work', [brief]);
        recordBuild();

        const result = next();
        expectStage(result, 'review', 'GPT-6.2 Sol');

        const prompt = promptOf(result);
        expect(prompt).toContain(`git diff origin/${milestone}...${branch}`);

        expect(prompt).toMatch(/Changes to the brief[^\n]*\n\nNone\.\n$/);
    });

    it('sends a failed check back to the builder with its output', () => {
        writeBrief();
        recordBuild();
        const result = next([id], {
            CHECK_STATUS: '1',
            CHECK_FRONTEND: 'failed (lint & spelling)',
        });
        expectStage(result, 'build', 'Opus 5.5');

        expect(promptOf(result)).toContain('Frontend: failed (lint & spelling)');
    });

    it('sends a dirty worktree back to the builder even when the check passes', () => {
        writeBrief();
        recordBuild();
        write('notes.txt', 'Uncommitted\n');
        const result = next();
        expectStage(result, 'build', 'Opus 5.5');

        expect(promptOf(result)).toContain('notes.txt');
    });

    it('shows the reviewer how to see changes to the brief after it was first committed', () => {
        writeBrief();
        const first = git('rev-parse', 'HEAD');
        write(brief, `${readFileSync(path.join(fixture.worktree, brief), 'utf8')}\nAdded later.\n`);
        commit('Change the brief', [brief]);
        recordBuild();

        expect(promptOf(next())).toContain(`git diff ${first} HEAD -- ${brief}`);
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

    it('runs the comparison after the passing gate and offers the review', () => {
        writeBrief();
        recordComparisonFrames(id);
        recordBuild();
        const result = next();
        expect(calls()).toEqual([
            `check-step ${id} ${fixture.worktree}`,
            `compare-frames ${id} ${fixture.worktree}`,
        ]);

        expect(result.status).toBe(0);

        expect(result.output).toMatch(/^Next: review$/m);
    });

    it('returns to the builder with comparison errors, then offers the review', () => {
        writeBrief();
        recordComparisonFrames(id);
        recordBuild();
        const result = next([id], { COMPARISON_STATUS: '1' });
        expectStage(result, 'build', 'Opus 5.5');

        const prompt = promptOf(result);
        expect(prompt).toMatch(/comparison failed[^\n]*same round/i);

        const errors = prompt.match(/^Comparison error line \d+$/gm);
        expect(errors).toEqual(
            Array.from({ length: 200 }, (_, index) => `Comparison error line ${index + 1}`),
        );

        expect(prompt).not.toContain('Earlier comparison output');

        const retry = next();
        expect(retry.status).toBe(0);

        expect(retry.output).toMatch(/^Next: review$/m);
    });

    it('offers the review and prints the skip message when the step has no frames', () => {
        writeBrief();
        recordComparisonFrames('0.3');
        recordBuild();
        const result = next();
        expect(result.status).toBe(0);

        expect(result.output).toMatch(/^Next: review$/m);

        expect(result.output).toContain('No frames to compare for this step.');
    });
});

describe('finished reviews', () => {
    it('commits the pending review file on its own', () => {
        writeBrief();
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
        recordBuild();
        recordReview(1, 0);
        const result = next();
        expectStage(result, 'you');

        expect(result.output).toMatch(/^Why:.*--close/m);
    });

    it('opens a pull request when the step reaches the plan owner, then keeps it up to date', () => {
        writeBrief();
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

        expect(pullRequestBody()).toContain(
            '## Changes\n\nBuilt round 1.\n\n## Choices the plan left open\n\nChose a dash.\n\n## Verification\n\nOpened the sheet.\n',
        );

        expect(pullRequestBody()).not.toContain('Checks passed.');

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

    it('copies the latest review summary into the pull request description', () => {
        writeBrief();
        recordBuild();
        write(
            reviewPath(1),
            [
                '# Review round 1',
                '',
                '## Questions for you',
                '',
                'None.',
                '',
                '## Review summary',
                '',
                'Checked the rules. 1 must-fix, 1 should-fix.',
                '- should-fix (round 1): collapse duplicate shield helper.',
                '',
                '## Details',
                '',
                'Long round-1 detail.',
                '',
                'Open must-fix findings: 0',
                '',
            ].join('\n'),
        );

        expectStage(next(), 'you');

        expect(pullRequestBody()).toContain(
            '## Review summary\n\nChecked the rules. 1 must-fix, 1 should-fix.\n- should-fix (round 1): collapse duplicate shield helper.\n',
        );

        expect(pullRequestBody()).not.toContain('Long round-1 detail.');

        expect(pullRequestBody()).not.toContain('Open must-fix findings:');

        recordBuild(2);
        write(
            reviewPath(2),
            [
                '# Review round 2',
                '',
                '## Questions for you',
                '',
                'None.',
                '',
                '## Details',
                '',
                'Closed the must-fix finding.',
                '',
                '## Review summary',
                '',
                'Round 1 must-fix closed; no regressions.',
                '- should-fix (round 1): collapse duplicate shield helper.',
                '- should-fix (round 2): drop unused test fixture.',
                '',
                'Open must-fix findings: 0',
                '',
            ].join('\n'),
        );

        expectStage(next(), 'you');

        expect(pullRequestBody()).toContain(
            '## Review summary\n\nRound 1 must-fix closed; no regressions.\n- should-fix (round 1): collapse duplicate shield helper.\n- should-fix (round 2): drop unused test fixture.\n',
        );

        expect(pullRequestBody()).not.toContain('Checked the rules.');

        expect(pullRequestBody()).not.toContain('Closed the must-fix finding.');

        expect(pullRequestBody()).not.toContain('Open must-fix findings:');
    });

    it('puts the latest review questions first in the pull request description', () => {
        const review = (round, questions) =>
            `# Review round ${round}\n\n## Review summary\n\nSummary.\n\n## Questions for you\n\n${questions}\n\nOpen must-fix findings: 0\n`;
        writeBrief();
        recordBuild();
        write(reviewPath(1), review(1, '### Which dash?\n\n- **A.** Long.\n- **B.** Short.'));
        expectStage(next(), 'you');

        expect(pullRequestBody()).toMatch(
            /^## Context\n\nPlayers need the sheet\.\n\n## Questions for you\n\n### Which dash\?\n\n- \*\*A\.\*\* Long\.\n- \*\*B\.\*\* Short\.\n\n## Changes\n/,
        );

        expect(pullRequestBody().match(/Which dash/g)).toHaveLength(1);

        recordBuild(2);
        write(reviewPath(2), review(2, 'None.'));
        expectStage(next(), 'you');

        expect(pullRequestBody()).toMatch(
            /^## Context\n\nPlayers need the sheet\.\n\n## Questions for you\n\nNone\.\n\n## Changes\n/,
        );

        expect(pullRequestBody()).not.toContain('Which dash');
    });

    it.each([
        ['no questions section', ''],
        ['an empty questions section', '## Questions for you\n\n'],
    ])('refuses a review with %s before committing it', (_, questions) => {
        writeBrief();
        recordBuild();
        write(reviewPath(1), `# Review\n\n${questions}## Findings\n\nOpen must-fix findings: 0\n`);
        const head = git('rev-parse', 'HEAD');
        const refused = next();
        expect(refused.status).not.toBe(0);

        expect(refused.output).toContain(reviewPath(1));

        expect(refused.output).toContain('## Questions for you');

        expect(git('rev-parse', 'HEAD')).toBe(head);

        // The reviewer adds the section and runs the same command again.
        writeReview(1, 0);
        expectStage(next(), 'you');
    });

    it.each([[[id]], [[id, '--close']]])(
        'refuses a committed review from before the questions section: %j',
        (args) => {
            writeBrief();
            recordBuild();
            write(reviewPath(1), '# Review\n\nOpen must-fix findings: 0\n');
            commit('Older review', [reviewPath(1)]);
            writeLog();
            const head = git('rev-parse', 'HEAD');
            const refused = next(args);
            expect(refused.status).not.toBe(0);

            expect(refused.output).toContain('## Questions for you');

            expect(git('rev-parse', 'HEAD')).toBe(head);

            expect(calls().filter((call) => call.startsWith('gh '))).toEqual([]);
        },
    );

    it('sends must-fix findings to the builder, then the fixes to the reviewer', () => {
        writeBrief();
        recordBuild();
        recordReview(1, 2);
        const reviewCommit = git('rev-parse', 'HEAD');
        const fixes = next();
        expectStage(fixes, 'fixes', 'Opus 5.5');

        expect(promptOf(fixes)).toContain(reviewPath(1));

        recordBuild(2);
        const failed = next([id], { CHECK_STATUS: '1' });
        expectStage(failed, 'fixes', 'Opus 5.5');

        const check = next();
        expectStage(check, 'fix check', 'GPT-6.2 Sol');

        expect(promptOf(check)).toContain(`git diff ${reviewCommit}...${branch}`);

        expect(promptOf(check)).toContain(reviewPath(2));
    });

    it.each([
        [0, /^Why: approve the step.*--close$/m],
        [1, /^Why: must-fix findings are still open after the fixes: 1$/m],
    ])('goes to the plan owner after the fix check with %i still open', (open, why) => {
        writeBrief();
        recordBuild();
        recordReview(1, 2);
        recordBuild(2);
        recordReview(2, 1);
        const secondFix = next();
        expectStage(secondFix, 'fixes', 'Opus 5.5');

        expect(promptOf(secondFix)).toContain(reviewPath(2));

        const previousReview = git('rev-parse', 'HEAD');
        recordBuild(3);
        const recheck = next();
        expectStage(recheck, 'fix check', 'GPT-6.2 Sol');

        expect(promptOf(recheck)).toContain(`git diff ${previousReview}...${branch}`);

        expect(promptOf(recheck)).toContain(reviewPath(3));

        writeReview(3, open);
        const result = next();
        expectStage(result, 'you');

        expect(result.output).toMatch(why);

        expect(result.output).toContain(`Pull request: ${pullRequest}\n`);
    });

    it('routes safe improvements alone to fixes and blocks early close', () => {
        writeBrief();
        recordBuild();
        write(
            reviewPath(1),
            '## Questions for you\nNone.\n\n## Review summary\n- [safe] should-fix (round 1) Remove duplication.\n\nOpen must-fix findings: 0\n',
        );
        expectStage(next(), 'fixes', 'Opus 5.5');

        writeLog();
        expect(next([id, '--close']).status).not.toBe(0);
    });

    it('names a review whose must-fix count is missing', () => {
        writeBrief();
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

/**
 * Writes a conversation the way Antigravity does: a SQLite database of protobuf messages.
 *
 * @param name - The database's file name, without its extension.
 * @param folder - The folder the conversation ran in.
 * @param calls - One entry per model call, each with the model and its token counts. Leave the counts
 *   out for a call that failed.
 */
function writeAntigravityConversation(name, folder, calls) {
    const file = path.join(
        fixture.home,
        '.t3/userdata/providers/antigravity/account/antigravity-acp/conversations',
        `${name}.db`,
    );
    mkdirSync(path.dirname(file), { recursive: true });
    const database = new DatabaseSync(file);
    database.exec('CREATE TABLE trajectory_metadata_blob (id text, data blob)');
    database.exec('CREATE TABLE gen_metadata (idx integer, data blob)');
    database
        .prepare('INSERT INTO trajectory_metadata_blob VALUES (?, ?)')
        .run('main', Buffer.concat([field(7, `file://${folder}`), field(7, 'file:///skills')]));
    calls.forEach(({ model, input, cached, output }, index) => {
        const usage = Buffer.concat([field(2, input), field(3, output), field(5, cached)]);
        const call = Buffer.concat([usage.length ? field(4, usage) : usage, field(19, model)]);
        database.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(index, field(1, call));
    });
    database.close();
}

/** One protobuf field: a number, or a string or message. Zero and missing numbers are left out. */
function field(number, value) {
    if (!value) return Buffer.alloc(0);
    if (typeof value === 'number') return Buffer.concat([varint(number << 3), varint(value)]);
    const bytes = Buffer.from(value);
    return Buffer.concat([varint((number << 3) | 2), varint(bytes.length), bytes]);
}

function varint(value) {
    const bytes = [];
    for (; value > 127; value = Math.floor(value / 128)) bytes.push((value % 128) | 128);
    return Buffer.from([...bytes, value]);
}

function writeRecords(file, records) {
    writeFile(path.join(fixture.home, file), records.map(JSON.stringify).join('\n') + '\n');
}

function writeLog() {
    write(
        log,
        'Approved by the plan owner.\nCodex usage when it reached you: TBD\nClaude usage at closing: TBD\nAgent tokens: TBD\n',
    );
}

describe('screenshots in the pull request', () => {
    const comparison = `${sheet}/comparison/${id}`;
    const phonePair = { frame: '1', mockup: 'character-list', route: '/', viewport: '390x812' };

    /**
     * Writes the start of a PNG, which is as much as the script reads.
     * @param file - The file's name in the comparison folder.
     * @param width - The image's width in pixels.
     * @param content - Text that makes this image different from the others.
     */
    function writeScreenshot(file, width, content = file) {
        const header = Buffer.alloc(24);
        header.writeUInt32BE(width, 16);
        write(`${comparison}/${file}`, Buffer.concat([header, Buffer.from(content)]));
    }

    /** Records a step that is ready for the plan owner, with these entries in frames.json. */
    function recordReviewedStep(entries) {
        writeBrief();
        // The real repository ignores comparison pages too.
        write('.gitignore', `${sheet}/comparison/\n`);
        write(`${sheet}/frames.json`, JSON.stringify({ [id]: entries }));
        commit('Set fixture comparison frames', ['.gitignore', `${sheet}/frames.json`]);
        recordBuild();
        recordReview(1, 0);
    }

    function originGit(...args) {
        return runGit(args, { cwd: fixture.origin });
    }

    it('shows each app screenshot beside its mockup, and the mockup-only frames after them', () => {
        recordReviewedStep([
            { frame: '59', mockup: 'character-sheet' },
            phonePair,
            { ...phonePair, frame: 'd1', viewport: '1440x900' },
            { frame: '60', mockup: 'character-sheet' },
        ]);
        for (const side of ['app', 'mockup']) {
            writeScreenshot(`1-${side}.png`, 780);
            writeScreenshot(`d1-${side}.png`, 2880);
        }
        writeScreenshot('59-mockup.png', 780);
        writeScreenshot('60-mockup.png', 780);
        write(`${comparison}/commit`, `${git('rev-parse', 'HEAD~1')}\n`);
        expectStage(next(), 'you');

        const pictures = originGit('rev-parse', 'screenshots');
        const image = (file, alt, width) =>
            `<img src="${repositoryUrl}/raw/${pictures}/${file}" alt="${alt}" width="${width}">`;
        expect(pullRequestBody()).toContain(
            [
                '## Screenshots',
                `Taken at ${git('rev-parse', 'HEAD~1')}.`,
                '',
                '| Frame | App | Mockup |',
                '| --- | --- | --- |',
                `| 1 | ${image('1-app.png', 'Frame 1, app', 250)} | ${image('1-mockup.png', 'Frame 1, mockup', 250)} |`,
                `| d1 | ${image('d1-app.png', 'Frame d1, app', 400)} | ${image('d1-mockup.png', 'Frame d1, mockup', 400)} |`,
                '',
                'Mockup frames, in order: 59, 60',
                '',
                // On one line, because GitHub gives an image on its own line a paragraph of its own.
                `${image('59-mockup.png', 'Frame 59, mockup', 250)} ${image('60-mockup.png', 'Frame 60, mockup', 250)}`,
                '',
            ].join('\n'),
        );

        // The branch holds the pictures and nothing of the repository's.
        expect(originGit('ls-tree', '-r', '--name-only', 'screenshots').split('\n')).toEqual([
            '1-app.png',
            '1-mockup.png',
            '59-mockup.png',
            '60-mockup.png',
            'd1-app.png',
            'd1-mockup.png',
        ]);

        expect(git('status', '--porcelain')).toBe('');
    });

    it('publishes explained before and after pairs from a step manifest', () => {
        recordReviewedStep([]);
        const manifest = `${sheet}/frames/${id}.json`;
        write(manifest, JSON.stringify({ [id]: [{ frame: '59', change: 'Fit labels' }] }));
        commit('Add a changed frame', [manifest]);
        writeScreenshot('59-before.png', 780);
        writeScreenshot('59-mockup.png', 780);
        write(`${comparison}/commit`, 'abc\n');
        expectStage(next(), 'you');

        expect(pullRequestBody()).toMatch(/59 · Fit labels .*59-before.png.*59-mockup.png/);
    });

    it('keeps earlier pictures reachable, and adds no commit when they have not changed', () => {
        recordReviewedStep([{ frame: '59', mockup: 'character-sheet' }]);
        writeScreenshot('59-mockup.png', 780, 'first');
        write(`${comparison}/commit`, 'abc\n');
        expectStage(next(), 'you');
        const first = originGit('rev-parse', 'screenshots');

        expectStage(next(), 'you');
        expect(originGit('rev-parse', 'screenshots')).toBe(first);

        writeScreenshot('59-mockup.png', 780, 'second');
        expectStage(next(), 'you');
        const second = originGit('rev-parse', 'screenshots');
        expect(originGit('rev-parse', `${second}^`)).toBe(first);

        expect(pullRequestBody()).toContain(`/raw/${second}/59-mockup.png`);

        expect(pullRequestBody()).not.toContain(first);
    });

    it('still shows them after the step closes', () => {
        recordReviewedStep([{ frame: '59', mockup: 'character-sheet' }]);
        writeScreenshot('59-mockup.png', 780);
        write(`${comparison}/commit`, 'abc\n');
        writeLog();
        expect(next([id, '--close']).status).toBe(0);

        expect(pullRequestBody()).toContain(
            `/raw/${originGit('rev-parse', 'screenshots')}/59-mockup.png`,
        );
    });

    it('has no section for a step without a finished comparison', () => {
        recordReviewedStep([{ frame: '59', mockup: 'character-sheet' }]);
        // A comparison that stopped early leaves pictures but no commit file.
        writeScreenshot('59-mockup.png', 780);
        expectStage(next(), 'you');

        expect(pullRequestBody()).not.toContain('Screenshots');

        expect(originGit('branch', '--list', 'screenshots')).toBe('');
    });
});

describe('closing an approved step', () => {
    it('logs usage, pushes and merges the PR, and removes only the remote step branch', () => {
        writeBrief();
        recordBuild(1);
        recordReview(1, 1);
        recordBuild(2);
        recordReview(2, 0);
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
            'Agent tokens: claude-opus-5-5 1.5M (1.2M cached); gpt-6.2-astra 920 (100 cached); gpt-6.2-sol 310k (200k cached)',
            expect.stringMatching(/^Build: \d+s .*Review rounds: 2 .*Decision wait: \d+s$/),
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

    it('requires the current remote milestone before closing even if the fetched ref is stale', () => {
        writeBrief();
        recordBuild();
        recordReview(1, 0);
        writeLog();
        const head = git('rev-parse', 'HEAD');
        const base = git('rev-parse', `origin/${milestone}`);
        const advanced = git(
            'commit-tree',
            `${base}^{tree}`,
            '-p',
            base,
            '-m',
            'Another step merged',
        );
        git('push', 'origin', `${advanced}:refs/heads/another-step`);
        git('--git-dir', fixture.origin, 'update-ref', `refs/heads/${milestone}`, advanced);
        expect(git('rev-parse', `origin/${milestone}`)).toBe(base);

        const result = next([id, '--close']);

        expect(result.status).not.toBe(0);

        expect(result.output).toContain(`origin/${milestone} has moved`);

        expect(git('rev-parse', 'HEAD')).toBe(head);

        expect(calls().some((call) => call.startsWith('gh pr merge '))).toBe(false);
    });

    it('can retry closing after a failed merge without duplicating the log commit', () => {
        writeBrief();
        recordBuild();
        recordReview(1, 0);
        writeLog();

        const first = next([id, '--close'], { PR_MERGE_FAILS: '1' });

        expect(first.status).not.toBe(0);

        const committedLog = git('rev-parse', 'HEAD');

        expect(next([id, '--close']).status).toBe(0);

        expect(git('rev-parse', 'HEAD')).toBe(committedLog);

        expect(calls().filter((call) => call.startsWith('gh pr merge '))).toHaveLength(2);
    });

    it('merges the pull request that is already open, with the log entry in it', () => {
        writeBrief();
        recordBuild();
        recordReview(1, 0);
        expectStage(next(), 'you');
        writeLog();

        const result = next([id, '--close']);
        expect(result.status).toBe(0);

        expect(calls().filter((call) => call.startsWith('gh pr create '))).toHaveLength(1);

        const pushedHead = readFileSync(path.join(fixture.root, 'pushed-head'), 'utf8').trim();
        expect(pullRequestBody()).toContain(`${repositoryUrl}/blob/${pushedHead}/${log}`);

        expect(git('show', `HEAD:${log}`)).toMatch(
            /Build: \d+s .*Review rounds: 1 .*Decision wait: \d+s/,
        );

        expect(calls().some((call) => call.startsWith(`gh pr merge ${pullRequest} `))).toBe(true);
    });

    it("adds Antigravity's tokens for this worktree", () => {
        writeBrief();
        recordBuild();
        recordReview(1, 0);
        writeUsageRecords();
        const neon = (input, cached, output) => ({ model: 'gemini-4-neon', input, cached, output });
        writeAntigravityConversation('review', fixture.worktree, [
            neon(18438, 0, 696),
            neon(7138, 1218439, 427),
            { model: 'gemini-4-neon' },
        ]);
        writeAntigravityConversation('check', fixture.worktree, [neon(50000, 5000, 4862)]);
        writeAntigravityConversation('other', `${fixture.worktree}-2`, [neon(900000, 0, 0)]);
        writeLog();

        expect(next([id, '--close']).status).toBe(0);

        expect(git('show', `HEAD:${log}`)).toContain(
            'Agent tokens: claude-opus-5-5 1.5M (1.2M cached); gemini-4-neon 1.3M (1.2M cached); gpt-6.2-astra 920',
        );
    });

    it("closes without Antigravity's tokens when its records can't be read", () => {
        writeBrief();
        recordBuild();
        recordReview(1, 0);
        writeUsageRecords();
        writeFile(
            path.join(
                fixture.home,
                '.t3/userdata/providers/antigravity/account/antigravity-acp/conversations/new.db',
            ),
            'Not a database',
        );
        writeLog();

        const result = next([id, '--close']);
        expect(result.status).toBe(0);

        expect(result.output).toContain("Antigravity's tokens are missing from the log entry.");

        expect(git('show', `HEAD:${log}`)).toContain('Agent tokens: claude-opus-5-5 1.5M');
    });

    it("closes without Claude's usage when its command fails", () => {
        writeBrief();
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

    /**
     * Creates an earlier step worktree and branch in the fixture repository.
     *
     * @param name - Directory name under the fixture root.
     * @param earlierBranch - Branch name checked out in the worktree.
     * @param setup - Optional flags controlling commit subject, merge state and dirty files.
     * @param setup.subject - Commit message on the worktree HEAD.
     * @param setup.unmerged - When true, skip merging the earlier branch into the milestone.
     * @param setup.dirty - When true, leave an untracked file in the worktree.
     */
    function addEarlierStep(name, earlierBranch, setup = {}) {
        const earlier = path.join(fixture.root, name);
        const mainGit = (...args) => runGit(args, { cwd: fixture.main });
        mainGit('worktree', 'add', '-b', earlierBranch, earlier, milestone);
        runGit(['commit', '--allow-empty', '-m', setup.subject ?? 'docs(0.2a): log the step'], {
            cwd: earlier,
        });
        // Pushing a step branch leaves a remote ref behind, which must not count as a merge.
        mainGit('push', 'origin', earlierBranch);
        if (!setup.unmerged) {
            mainGit('push', 'origin', `${earlierBranch}:${milestone}`);
            mainGit('fetch', '.', `${earlierBranch}:${milestone}`);
            git('merge', '--ff-only', earlierBranch);
        }
        if (setup.dirty) writeFile(path.join(earlier, 'notes.txt'), 'Keep me\n');
        return earlier;
    }

    /**
     * Stages an approved step ready to close and runs `bin/step-next <id> --close`.
     */
    function closeApprovedStep() {
        writeBrief();
        recordBuild();
        recordReview(1, 0);
        writeLog();
        return next([id, '--close']);
    }

    /**
     * Writes T3's thread projection table so worktree cleanup can inspect thread state.
     *
     * @param threads - Thread rows to insert, each with its worktree path and optional state flags.
     */
    function writeT3Threads(threads = []) {
        const file = path.join(fixture.home, '.t3/userdata/statev2.sqlite');
        mkdirSync(path.dirname(file), { recursive: true });
        const database = new DatabaseSync(file);
        database.exec(
            'CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, archived_at TEXT, deleted_at TEXT, payload_json TEXT NOT NULL)',
        );
        const insert = database.prepare(
            'INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?, ?)',
        );
        threads.forEach((thread, index) => {
            const payload = thread.payload ?? {
                worktreePath: thread.worktreePath ?? null,
                settledAt: thread.settledAt ?? null,
                settledOverride: thread.settledOverride ?? null,
                archivedAt: thread.archivedAt ?? null,
                deletedAt: thread.deletedAt ?? null,
                lineage: thread.subagent
                    ? { relationshipToParent: 'subagent', parentThreadId: 'parent' }
                    : { relationshipToParent: null, parentThreadId: null },
            };
            insert.run(
                `thread-${index}`,
                thread.archivedAtColumn !== undefined
                    ? thread.archivedAtColumn
                    : typeof thread.archivedAt === 'string'
                      ? thread.archivedAt
                      : null,
                thread.deletedAtColumn !== undefined
                    ? thread.deletedAtColumn
                    : typeof thread.deletedAt === 'string'
                      ? thread.deletedAt
                      : null,
                JSON.stringify(payload),
            );
        });
        database.close();
    }

    it.each([
        ['removes a closed and merged', {}, true],
        ['keeps an unmerged', { unmerged: true }, false],
        ['keeps a still open', { subject: 'docs(0.2a): record review round 1' }, false],
        ['keeps a closed but dirty', { dirty: true }, false],
    ])('%s earlier step worktree', (_case, setup, removed) => {
        const earlierBranch = 'sheet-m0/0.2a-earlier-step';
        const earlier = addEarlierStep('earlier step', earlierBranch, setup);
        writeT3Threads();

        const result = closeApprovedStep();
        expect(result.status).toBe(0);

        expect(existsSync(earlier)).toBe(!removed);

        expect(runGit(['branch', '--list', earlierBranch], { cwd: fixture.main }) === '').toBe(
            removed,
        );

        expect(result.output.includes(`Could not clean up ${earlier}`)).toBe(Boolean(setup.dirty));

        expect(existsSync(fixture.worktree)).toBe(true);

        expect(calls().filter((call) => call.startsWith('mise '))).toEqual(
            removed
                ? [
                      `mise exec -- bundle exec ruby script/drop_worktree_test_databases.rb ${earlier} ${fixture.worktree}/backend`,
                  ]
                : [],
        );
    });

    it('still closes the step when dropping an earlier worktree database fails', () => {
        const earlier = addEarlierStep('earlier step', 'sheet-m0/0.2a-earlier-step');
        writeT3Threads();
        fixture.env.DATABASE_URL = 'postgres://localhost/override';
        fixture.env.DROP_DATABASES_STATUS = '1';

        const result = closeApprovedStep();
        expect(result.status).toBe(0);

        expect(result.output).toContain(`Could not drop test databases for ${earlier}`);

        expect(existsSync(earlier)).toBe(false);
    });

    it.each([
        [
            'removes an earlier worktree once its top-level T3 threads are settled, archived or deleted',
            (earlier) => [
                { worktreePath: earlier, settledAt: '2026-12-17T10:00:00.123Z' },
                { worktreePath: earlier, archivedAt: '2026-12-17T10:01:00Z' },
                { worktreePath: earlier, deletedAt: '2026-12-17T10:02:00+00:00' },
            ],
            true,
        ],
        [
            'removes an earlier worktree when only a subagent thread is unsettled',
            (earlier) => [
                {
                    worktreePath: earlier,
                    settledAt: '2026-12-17T10:00:00Z',
                    settledOverride: 'settled',
                },
                { worktreePath: earlier, subagent: true },
            ],
            true,
        ],
        [
            'keeps an earlier worktree with an unsettled top-level T3 thread',
            (earlier) => [{ worktreePath: earlier }],
            false,
        ],
        [
            'keeps an earlier worktree when settled and unsettled top-level threads both point at it',
            (earlier) => [
                {
                    worktreePath: earlier,
                    settledAt: '2026-12-17T10:00:00Z',
                    settledOverride: 'settled',
                },
                { worktreePath: earlier },
            ],
            false,
        ],
        [
            'keeps an earlier worktree when settledOverride marks a thread active',
            (earlier) => [
                {
                    worktreePath: earlier,
                    settledAt: '2026-12-17T10:00:00Z',
                    settledOverride: 'active',
                },
            ],
            false,
        ],
    ])('%s', (_case, makeThreads, removed) => {
        const earlierBranch = 'sheet-m0/0.2a-earlier-step';
        const earlier = addEarlierStep('earlier step', earlierBranch);
        writeT3Threads(makeThreads(earlier));

        const result = closeApprovedStep();
        expect(result.status).toBe(0);

        expect(existsSync(earlier)).toBe(!removed);

        expect(runGit(['branch', '--list', earlierBranch], { cwd: fixture.main }) === '').toBe(
            removed,
        );

        expect(result.output).not.toContain('T3 threads could not be checked');
    });

    it('removes a settled earlier worktree while keeping another with an unsettled T3 thread', () => {
        const keptBranch = 'sheet-m0/0.2a-kept-step';
        const settledBranch = 'sheet-m0/0.1-settled-step';
        const kept = addEarlierStep('kept step', keptBranch, {
            subject: 'docs(0.2a): log the step',
        });
        const settled = addEarlierStep('settled step', settledBranch, {
            subject: 'docs(0.1): log the step',
        });
        writeT3Threads([
            { worktreePath: kept },
            { worktreePath: settled, settledAt: '2026-12-17T10:00:00Z' },
        ]);

        const result = closeApprovedStep();
        expect(result.status).toBe(0);

        expect(existsSync(kept)).toBe(true);

        expect(existsSync(settled)).toBe(false);

        expect(runGit(['branch', '--list', keptBranch], { cwd: fixture.main })).not.toBe('');

        expect(runGit(['branch', '--list', settledBranch], { cwd: fixture.main })).toBe('');
    });

    it.each([
        ['is missing', () => {}],
        [
            'is corrupt',
            () => writeFile(path.join(fixture.home, '.t3/userdata/statev2.sqlite'), 'Not SQLite'),
        ],
        [
            'has an unexpected payload shape',
            () => writeT3Threads([{ payload: { workspacePath: '/tmp/other' } }]),
        ],
        [
            'has a non-string settledAt',
            (earlier) => writeT3Threads([{ worktreePath: earlier, settledAt: false }]),
        ],
        [
            'has a malformed JSON settledAt timestamp',
            (earlier) => writeT3Threads([{ worktreePath: earlier, settledAt: 'unknown' }]),
        ],
        [
            'has a timezone-less settledAt timestamp',
            (earlier) =>
                writeT3Threads([{ worktreePath: earlier, settledAt: '2026-12-17T10:00:00' }]),
        ],
        [
            'has a malformed JSON archivedAt timestamp',
            (earlier) =>
                writeT3Threads([
                    { worktreePath: earlier, archivedAt: 'unknown', archivedAtColumn: null },
                ]),
        ],
        [
            'has a malformed JSON deletedAt timestamp',
            (earlier) =>
                writeT3Threads([
                    { worktreePath: earlier, deletedAt: 'unknown', deletedAtColumn: null },
                ]),
        ],
        [
            'has a malformed SQL archived_at timestamp',
            (earlier) => writeT3Threads([{ worktreePath: earlier, archivedAtColumn: 'unknown' }]),
        ],
        [
            'has a malformed SQL deleted_at timestamp',
            (earlier) => writeT3Threads([{ worktreePath: earlier, deletedAtColumn: 'unknown' }]),
        ],
        ['has an array worktreePath', (earlier) => writeT3Threads([{ worktreePath: [earlier] }])],
        [
            'has a non-string archivedAt',
            (earlier) => writeT3Threads([{ worktreePath: earlier, archivedAt: false }]),
        ],
        [
            'has an unknown settledOverride',
            (earlier) =>
                writeT3Threads([
                    {
                        worktreePath: earlier,
                        settledAt: '2026-12-17T10:00:00Z',
                        settledOverride: 'unsettled',
                    },
                ]),
        ],
        [
            'has a malformed lineage',
            (earlier) =>
                writeT3Threads([
                    {
                        payload: {
                            worktreePath: earlier,
                            settledAt: null,
                            lineage: 'subagent',
                        },
                    },
                ]),
        ],
    ])('keeps earlier worktrees and warns when the T3 database %s', (_case, prepareDb) => {
        const earlierBranch = 'sheet-m0/0.2a-earlier-step';
        const earlier = addEarlierStep('earlier step', earlierBranch);
        prepareDb(earlier);

        const result = closeApprovedStep();
        expect(result.status).toBe(0);

        expect(existsSync(earlier)).toBe(true);

        expect(runGit(['branch', '--list', earlierBranch], { cwd: fixture.main })).not.toBe('');

        expect(result.output).toContain(
            'Left earlier step worktrees in place because T3 threads could not be checked.',
        );

        expect(runGit(['ls-remote', '--heads', 'origin', branch], { cwd: fixture.main })).toBe('');
    });

    it('starts the next step from the worktree of one that closed', () => {
        writeBrief();
        recordBuild();
        recordReview(1, 0);
        writeLog();
        expect(next([id, '--close']).status).toBe(0);

        expect(next(['B2']).output).toContain(`Next: build\nModel: ${defaultBuilder}\n`);
    });

    it.each([[1], [2], [3]])(
        'closes with findings open only after the fix check: round %i',
        (round) => {
            writeBrief();
            recordBuild();
            recordReview(1, 1);
            for (let index = 2; index <= round; index++) {
                recordBuild(index);
                recordReview(index, 1);
            }
            writeLog();

            expect(next([id, '--close']).status === 0).toBe(round === 3);
        },
    );

    it.each([[[id]], [[id, '--close']]])('does nothing more for a closed step: %j', (args) => {
        writeBrief();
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
