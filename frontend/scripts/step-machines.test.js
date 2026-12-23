// cspell:words NOSYSTEM esac thinkpad worktrees
// The sheet build across two machines. Each has its own clone, home and name, and they share a bare
// repository standing in for GitHub.
const { spawn, spawnSync } = require('node:child_process');
const {
    cpSync,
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
const sheet = 'docs/sheet-build';
const milestone = 'feature/sheet-m9';
const thinkpad = 'ted-thinkpad-L15';
const tsm = 'ted-tsm';
const realGit = spawnSync('bash', ['-c', 'type -P git'], { encoding: 'utf8' }).stdout.trim();
let root;

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'step-machines-'));
    shell(root, `git init --quiet --bare origin.git && git init --quiet -b ${milestone} seed`);
    const seed = path.join(root, 'seed');
    for (const file of [
        'bin/step-next',
        'bin/step-launch',
        'bin/sheet-records.sh',
        'bin/antigravity-usage',
        `${sheet}/templates`,
    ]) {
        const source = path.join(repository, file);
        if (existsSync(source)) cpSync(source, path.join(seed, file), { recursive: true });
    }
    // Like the real one, it keeps a report outside the tracked files and names it in the output.
    writeFile(
        path.join(seed, 'bin/check-step'),
        `#!/usr/bin/env bash
echo "$1" >> "$MACHINE_HOME/checks"
reports=$(git rev-parse --path-format=absolute --git-path sheet-checks)/$1
mkdir -p "$reports"
printf '%s\\n' "Report: $reports/full.log" 'Frontend: checked' | tee "$reports/full.log"
exit "\${CHECK_STATUS:-0}"
`,
        0o755,
    );
    writeFile(path.join(seed, 'bin/compare-frames'), '#!/usr/bin/env bash\n', 0o755);
    writeFile(path.join(seed, '.gitignore'), `${sheet}/comparison/\n`);
    writeFile(
        path.join(seed, `${sheet}/milestone-9.html`),
        `<a href="#step-9-0">9.0 Tools<small>ThinkPad · Start now</small></a>
<a href="#step-9-1">9.1 Mockups<small>ted-tsm · Start now</small></a>
<a href="#step-9-2">9.2 Assembly<small>ThinkPad · After 9.0 and 9.1</small></a>
<a href="#step-9-3">9.3 Focus<small>ted-tsm · Start now</small></a>
`,
    );
    shell(
        seed,
        `git add . && git ${identity} commit --quiet -m Base && git push --quiet ../origin.git ${milestone}`,
    );
    for (const machine of [thinkpad, tsm]) addMachine(machine);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const identity = '-c user.name=Tests -c user.email=tests@example.com';

function writeFile(file, content, mode) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content, { mode });
}

/** Runs a command that has to work, and returns what it printed. */
function shell(cwd, command) {
    const result = spawnSync('bash', ['-c', command], { cwd, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`${command}\n${result.stderr}`);
    return result.stdout.trim();
}

function addMachine(machine) {
    const home = path.join(root, machine);
    const stub = (name, body) =>
        writeFile(path.join(home, 'stubs', name), `#!/usr/bin/env bash\n${body}\n`, 0o755);
    // Sets up a machine, then runs the rest of the command there, so one can act in the middle of
    // what the other is doing.
    stub(
        'on',
        `export HOME=${home} MACHINE_HOME=${home} ROOT=${root} GIT_CONFIG_NOSYSTEM=1
export PATH=${home}/stubs:\${PATH#${root}/*/stubs:}
exec "$@"`,
    );
    stub('uname', `echo ${machine}`);
    stub('claude', 'exit 1');
    // RACE_GIT runs once, just before the first Git command whose arguments contain RACE_ON. Commands
    // whose arguments contain FAIL_GIT fail, as they would without a connection.
    stub(
        'git',
        `[[ -z "\${FAIL_GIT:-}" || "$*" != *"$FAIL_GIT"* ]] || { echo 'No connection' >&2; exit 128; }
if [[ -n "\${RACE_ON:-}" && "$*" == *"$RACE_ON"* ]] && mkdir "$ROOT/raced" 2>/dev/null; then
    # Only the script that ran Git should hold its locks, as when another terminal races it.
    (for fd in {10..20}; do eval "exec $fd>&-"; done; exec bash -c "$RACE_GIT") > "$ROOT/race-output" 2>&1
fi
exec ${realGit} "$@"`,
    );
    stub(
        'gh',
        `set -eu
origin="${realGit} --git-dir=$ROOT/origin.git"
case "$1 $2" in
    "repo view") echo https://github.example.com/fixture ;;
    "pr list") if [[ -f "$ROOT/pulls/$4" ]]; then echo "$4"; fi ;;
    "pr create") while [[ "$1" != --head ]]; do shift; done
        mkdir -p "$ROOT/pulls/$(dirname "$2")"; branch=$2
        while [[ "$1" != --body-file ]]; do shift; done
        cp "$2" "$ROOT/pulls/$branch"; echo "$branch" ;;
    "pr edit") cp "$5" "$ROOT/pulls/$3" ;;
    "pr merge")
        if [[ -n "\${RACE_MERGE:-}" ]] && mkdir "$ROOT/raced" 2>/dev/null; then
            bash -c "$RACE_MERGE" > "$ROOT/race-output" 2>&1 || true
        fi
        [[ -z "\${MERGE_FAILS:-}" ]] || exit 1
        # GitHub merges whatever has no conflicts, even when the milestone has moved.
        tree=$($origin merge-tree --write-tree ${milestone} "$6")
        merge=$($origin ${identity} commit-tree "$tree" -p ${milestone} -p "$6" -m "Merge $3")
        $origin update-ref refs/heads/${milestone} "$merge" ;;
esac`,
    );
    on(
        machine,
        root,
        `git config --global user.name Tests
git config --global user.email tests@example.com
git clone --quiet -b ${milestone} origin.git ${machine}/clone`,
    );
}

/** The command line that runs something in one of a machine's folders, from anywhere. */
function commandOn(machine, folder, command) {
    return `cd ${folder} && ${root}/${machine}/stubs/on bash -c '${command}'`;
}

/** Runs a command that has to work on a machine. */
function on(machine, folder, command) {
    return shell(root, commandOn(machine, folder, command));
}

/** Runs a command that may be refused, with extra environment variables. */
function attempt(machine, folder, command, env = {}) {
    const result = spawnSync('bash', ['-c', commandOn(machine, folder, command)], {
        encoding: 'utf8',
        env: { ...process.env, ...env },
    });
    return { status: result.status, output: result.stdout + result.stderr };
}

const clone = (machine) => path.join(root, machine, 'clone');
const branchOf = (id) => `sheet-m9/${id}-work`;
const worktree = (machine, id) => path.join(root, machine, id);

/** Runs `bin/step-launch` on the coordinator, or on another machine. */
function launch(args, { machine = thinkpad, env } = {}) {
    return attempt(machine, clone(machine), `bin/step-launch ${args}`, env);
}

function next(machine, id, args = '', env = {}) {
    return attempt(machine, worktree(machine, id), `bin/step-next ${id} ${args}`, env);
}

function originRefs(pattern) {
    return shell(root, `git --git-dir=origin.git for-each-ref --format='%(refname)' ${pattern}`);
}

function pullRequest(id) {
    return readFileSync(path.join(root, 'pulls', branchOf(id)), 'utf8');
}

/** Commits files on a machine's step worktree without pushing them. */
function commitFiles(machine, id, files) {
    for (const [file, content] of Object.entries(files)) {
        writeFile(path.join(worktree(machine, id), sheet, file), content);
    }
    on(machine, worktree(machine, id), 'git add . && git commit --quiet -m Work');
}

/** Starts a step's worktree with a brief. */
function startStep(machine, id, questions = 'None.') {
    on(
        machine,
        clone(machine),
        `git fetch --quiet && git worktree add --quiet --no-track -b ${branchOf(id)} ${worktree(machine, id)} origin/${milestone}`,
    );
    commitFiles(machine, id, {
        [`briefs/${id}.md`]: `# Step ${id}: Work\n\nMilestone branch: ${milestone}     Step branch: ${branchOf(id)}\nImplementer: Opus 5.6\nReviewer: GPT-6.3 Astra\n\n## Needs the plan owner\n${questions}\n`,
    });
}

/** Takes a step to where the plan owner has approved it, with one picture to publish. */
function approveStep(machine, id) {
    startStep(machine, id);
    commitFiles(machine, id, {
        [`handoffs/${id}.md`]: '# Handoff\n\n## Context\n\nWork.\n',
        [`frames/${id}.json`]: JSON.stringify({ [id]: [{ frame: id }] }),
    });
    commitFiles(machine, id, {
        [`reviews/${id}-round-1.md`]: '## Questions for you\nNone.\n\nOpen must-fix findings: 0\n',
    });
    const comparison = path.join(worktree(machine, id), sheet, 'comparison', id);
    writeFile(path.join(comparison, `${id}-mockup.png`), `${id}${'.'.repeat(30)}`);
    writeFile(path.join(comparison, 'commit'), 'abc\n');
    writeFile(path.join(worktree(machine, id), sheet, `log/${id}.md`), 'Approved.\n');
}

/** Merges a step's log entry, which is what marks its prerequisites as done. */
function mergeStep(id) {
    const seed = path.join(root, 'seed');
    writeFile(path.join(seed, sheet, `log/${id}.md`), 'Done.\n');
    shell(
        seed,
        `git pull --quiet --rebase ../origin.git ${milestone} 2>/dev/null; git add . && git ${identity} commit --quiet -m 'Close ${id}' && git push --quiet ../origin.git HEAD:${milestone}`,
    );
}

const question = (waits) =>
    `### Which dash?\n\n- **Options.** A or B, as 9.3 has it.\n- **What waits on it.** This step can merge\n  first. ${waits}\n`;

describe('launching a step', () => {
    it('records the machine, models and paths, then prints the build prompt', () => {
        const result = launch(
            `9.1 --on ${tsm} --owns "mockups/**" --owns docs/design.html --implementer "Gemini 4 Neon on Cursor"`,
        );
        expect(result.status).toBe(0);

        expect(result.output).toContain(`Machine: ${tsm}\n`);

        expect(result.output).toContain('Next: build\nModel: Gemini 4 Neon on Cursor\n');

        expect(result.output).toContain('Implementer: Gemini 4 Neon on Cursor\nReviewer: GPT-6.3');

        const listed = launch('', { machine: tsm }).output;
        for (const line of [
            `Step 9.1 on ${tsm}`,
            'Implementer: Gemini 4 Neon on Cursor',
            'Reviewer: GPT-6.3 Astra on Codex, medium effort',
            'Owns: mockups/**',
            'Owns: docs/design.html',
        ]) {
            expect(listed.split('\n')).toContain(line);
        }
    });

    it('lists the pushed branch to resume', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        expect(launch('').output).toContain('Branch: none pushed yet');

        startStep(tsm, '9.1');
        next(tsm, '9.1');
        expect(launch('').output).toMatch(
            new RegExp(`Branch: ${branchOf('9.1')} at [0-9a-f]{7}.*\n.*bin/step-next 9.1`),
        );
    });

    it.each([
        ['another machine launches it', {}, { machine: tsm }, 'Only ted-thinkpad-L15'],
        ['no path is given', { owns: '' }, {}, '--owns'],
        ['the plan does not have it', { id: '9.9' }, {}, 'milestone-9.html'],
        ['a prerequisite is unmerged', { id: '9.2' }, {}, 'waits for 9.1'],
        ['it has already merged', { id: '9.0' }, {}, 'already merged'],
        [
            'a model would review its own work',
            { models: '--reviewer "Opus 5.6"' },
            {},
            'review its own',
        ],
    ])('refuses and records nothing when %s', (_case, step, options, message) => {
        mergeStep('9.0');
        const { id = '9.1', owns = '--owns mockups', models = '' } = step;
        const result = launch(`${id} --on ${tsm} ${owns} ${models}`, options);
        expect(result.status).not.toBe(0);

        expect(result.output).toContain(message);

        expect(originRefs('refs/sheet-steps')).toBe('');
    });

    it('launches a step once both of its prerequisites have merged', () => {
        mergeStep('9.0');
        mergeStep('9.1');
        expect(launch(`9.2 --on ${thinkpad} --owns app`).status).toBe(0);
    });

    it.each([
        ['src/play/**', 'src/play/card.tsx', true],
        ['src/play/card.tsx', 'src/play', true],
        ['src/tabs.tsx', 'src/tabs.tsx', true],
        ['src/play/**', 'src/player.tsx', false],
        ['src/tabs', 'src/tabs-old', false],
    ])('compares the active %s with %s', (active, wanted, conflict) => {
        launch(`9.1 --on ${tsm} --owns docs --owns "${active}"`);
        const result = launch(`9.3 --on ${thinkpad} --owns "${wanted}"`);
        expect(result.status !== 0).toBe(conflict);

        expect(result.output.includes(`Step 9.1 on ${tsm} owns ${active}`)).toBe(conflict);
    });

    it('holds only the step an active sibling is waiting to decide', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        startStep(tsm, '9.1', question('9.3 needs the answer.'));
        next(tsm, '9.1');
        const held = launch(`9.3 --on ${thinkpad} --owns app`);
        expect(held.status).not.toBe(0);

        expect(held.output).toContain('9.3 needs the answer.');

        expect(launch(`9.0 --on ${thinkpad} --owns bin`).status).toBe(0);

        // The newest document carries every question that is still open.
        commitFiles(tsm, '9.1', { 'handoffs/9.1.md': '## Questions for you\nNone.\n' });
        next(tsm, '9.1');
        expect(launch(`9.3 --on ${thinkpad} --owns app`).status).toBe(0);
    });

    it('reads questions from the latest review', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        startStep(tsm, '9.1');
        const push = (name, questions) => {
            commitFiles(tsm, '9.1', { [name]: `## Questions for you\n${questions}\n` });
            on(tsm, worktree(tsm, '9.1'), 'git push --quiet origin HEAD');
        };
        push('handoffs/9.1.md', 'None.');
        push('reviews/9.1-round-1.md', question('9.3 needs the answer.'));
        expect(launch(`9.3 --on ${thinkpad} --owns app`).output).toContain('9.3 needs the answer.');

        push('reviews/9.1-round-2.md', 'None.');
        expect(launch(`9.3 --on ${thinkpad} --owns app`).status).toBe(0);
    });

    it('ignores the record of a step whose close was killed after it merged', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        mergeStep('9.1');
        expect(launch(`9.3 --on ${tsm} --owns mockups`).status).toBe(0);
    });

    it.each([
        ['nothing', false],
        ['a branch without a brief', true],
    ])('says when an active sibling has pushed %s', (_case, pushed) => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        if (pushed)
            on(tsm, clone(tsm), `git push --quiet origin HEAD:refs/heads/${branchOf('9.1')}`);
        const result = launch(`9.3 --on ${thinkpad} --owns app`);
        expect(result.status).toBe(0);

        expect(result.output).toContain(`Step 9.1 on ${tsm} has pushed no brief`);
    });

    it('holds a step whose question moved into the milestone plan', () => {
        const plan = path.join(root, 'seed', sheet, 'milestone-9.html');
        writeFileSync(
            plan,
            `${readFileSync(plan, 'utf8')}<p><b>What waits on it.</b> The order of\n  9.3 and nothing else.</p>\n<p>9.0 is separate.</p>\n`,
        );
        mergeStep('9.1');
        expect(launch(`9.3 --on ${tsm} --owns app`).output).toContain('9.3 and nothing else');

        expect(launch(`9.0 --on ${tsm} --owns app`).status).toBe(0);
    });

    it('gives simultaneous launches one prompt between them', async () => {
        const command = commandOn(
            thinkpad,
            clone(thinkpad),
            `bin/step-launch 9.1 --on ${tsm} --owns mockups`,
        );
        const outputs = await Promise.all(
            [1, 2, 3].map(
                () =>
                    new Promise((resolve) => {
                        const child = spawn('bash', ['-c', `${command} 2>&1`]);
                        let output = '';
                        child.stdout.on('data', (data) => (output += data));
                        child.on('close', () => resolve(output));
                    }),
            ),
        );
        expect(outputs.filter((output) => output.includes('Prompt:'))).toHaveLength(1);

        expect(outputs.filter((output) => output.includes('already active'))).toHaveLength(2);
    });

    it('lets the first of two overlapping launches record its paths before checking the second', () => {
        const output = path.join(root, 'second-launch');
        const second = commandOn(
            thinkpad,
            clone(thinkpad),
            `bin/step-launch 9.3 --on ${tsm} --owns mockups/card`,
        );
        const first = launch(`9.1 --on ${tsm} --owns mockups`, {
            env: {
                RACE_ON: ':refs/sheet-steps/',
                // Long enough for the second launch to finish if nothing makes it wait.
                RACE_GIT: `(${second}; echo "exit $?") > ${output} 2>&1 & sleep 3`,
            },
        });
        expect(first.output).toContain('Prompt:');

        shell(root, `timeout 20 bash -c 'until grep -q ^exit ${output}; do sleep 0.1; done'`);
        expect(readFileSync(output, 'utf8')).toBe(
            `Step 9.1 on ${tsm} owns mockups, which overlaps mockups/card.\nexit 1\n`,
        );

        expect(originRefs('refs/sheet-steps')).toBe('refs/sheet-steps/9.1');
    });

    it.each([
        ['the active steps', 'refs/sheet-steps/*'],
        ["an active step's branch", 'refs/heads/sheet-m9/9.1-*'],
        ["the step's own branch", 'refs/heads/sheet-m9/9.3-*'],
    ])('records nothing when it cannot look up %s', (_case, lookup) => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        const result = launch(`9.3 --on ${tsm} --owns app`, { env: { FAIL_GIT: lookup } });
        expect(result.status).not.toBe(0);

        expect(result.output).not.toContain('Prompt:');

        expect(originRefs('refs/sheet-steps')).toBe('refs/sheet-steps/9.1');
    });

    it('adopts a step that started before records existed without starting it again', () => {
        startStep(tsm, '9.1');
        next(tsm, '9.1');
        const result = launch(`9.1 --on ${tsm} --owns mockups`);
        expect(result.status).toBe(0);

        expect(result.output).toContain(`Branch: ${branchOf('9.1')}`);

        expect(result.output).not.toContain('Prompt:');

        expect(launch('').output).toContain('Implementer: Opus 5.6\nReviewer: GPT-6.3 Astra\n');
    });
});

describe('moving a step to another machine', () => {
    it('resumes a failed run from its pushed branch, checks it again and stops the old worker', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        startStep(tsm, '9.1');
        commitFiles(tsm, '9.1', { 'handoffs/9.1.md': '# Handoff\n' });
        expect(next(tsm, '9.1', '', { CHECK_STATUS: '1' }).output).toContain('Next: build');

        const moved = launch(`9.1 --take-over --on ${thinkpad}`);
        expect(moved.status).toBe(0);

        expect(moved.output).toContain(`Machine: ${thinkpad}\n`);

        expect(moved.output).toContain(`Branch: ${branchOf('9.1')}`);

        expect(moved.output).not.toContain('Prompt:');

        expect(launch('').output).toContain('Owns: mockups');

        on(
            thinkpad,
            clone(thinkpad),
            `git fetch --quiet && git worktree add --quiet ${worktree(thinkpad, '9.1')} ${branchOf('9.1')}`,
        );
        expect(next(thinkpad, '9.1').output).toContain('Next: review');

        expect(readFileSync(path.join(root, thinkpad, 'checks'), 'utf8')).toBe('9.1\n');

        const returned = next(tsm, '9.1');
        expect(returned.status).not.toBe(0);

        expect(returned.output).toContain(`Step 9.1 belongs to ${thinkpad}`);
    });

    it('prints the build prompt again when the worker never pushed anything', () => {
        launch(`9.1 --on ${tsm} --owns mockups --implementer "Gemini 4 Neon"`);
        const moved = launch(`9.1 --take-over --on ${thinkpad}`);
        expect(moved.output).toContain('Next: build\nModel: Gemini 4 Neon\n');

        expect(launch('').output).toContain(`Step 9.1 on ${thinkpad}`);
    });

    it('does not mistake a failed branch lookup for a step that was never pushed', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        const result = launch(`9.1 --take-over --on ${thinkpad}`, {
            env: { FAIL_GIT: 'refs/heads/sheet-m9/9.1-*' },
        });
        expect(result.status).not.toBe(0);

        expect(result.output).not.toContain('Prompt:');

        expect(launch('').output).toContain(`Step 9.1 on ${tsm}`);
    });

    it('changes nothing when it cannot tell which machine owns the step', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        startStep(tsm, '9.1');
        const result = next(tsm, '9.1', '', { FAIL_GIT: 'refs/sheet-steps/9.1' });
        expect(result.status).not.toBe(0);

        expect(result.output).toContain('Could not check which machine owns step 9.1');

        expect(originRefs(`refs/heads/${branchOf('9.1')}`)).toBe('');
    });

    it.each([
        ['the step is not active', { launched: false }, 'is not active'],
        ['another machine asks', { machine: tsm }, 'Only ted-thinkpad-L15'],
    ])('refuses when %s', (_case, { launched = true, machine }, message) => {
        if (launched) launch(`9.1 --on ${tsm} --owns mockups`);
        const result = launch(`9.1 --take-over --on ${thinkpad}`, { machine });
        expect(result.status).not.toBe(0);

        expect(result.output).toContain(message);
    });
});

describe('checking a step before its review', () => {
    it('repeats the full check only when there is no passed report for the commit', () => {
        const checks = () =>
            readFileSync(path.join(root, tsm, 'checks'), 'utf8').match(/9\.1/g).length;
        startStep(tsm, '9.1');
        commitFiles(tsm, '9.1', { 'handoffs/9.1.md': '# Handoff\n' });
        next(tsm, '9.1', '', { CHECK_STATUS: '1' });
        const passed = next(tsm, '9.1').output;
        expect(passed).toContain('Next: review');

        expect(checks()).toBe(2);

        const reused = next(tsm, '9.1').output;
        expect(reused).toContain('Next: review');

        expect(reused.match(/^Frontend: checked$/gm)).toHaveLength(1);

        expect(checks()).toBe(2);

        on(tsm, worktree(tsm, '9.1'), 'rm "$(git rev-parse --git-path sheet-checks)/9.1/full.log"');
        next(tsm, '9.1');
        expect(checks()).toBe(3);

        commitFiles(tsm, '9.1', { 'handoffs/9.1.md': '# Handoff, again\n' });
        next(tsm, '9.1');
        expect(checks()).toBe(4);
    });
});

describe('publishing and closing from two machines', () => {
    // Kills bin/step-next and the stand-in command that ran this.
    const killScript = 'kill -9 $(ps -o ppid= -p $PPID) $PPID';
    const closeOn = (machine, id) =>
        commandOn(machine, worktree(machine, id), `bin/step-next ${id} --close`);

    /** Checks that a PR's picture is on a commit that the screenshots branch still leads to. */
    function expectReachablePicture(id) {
        const [, commit, file] = pullRequest(id).match(/\/raw\/([0-9a-f]{40})\/(\S+)"/);
        expect(file).toBe(`${id}-mockup.png`);

        shell(
            root,
            `git --git-dir=origin.git merge-base --is-ancestor ${commit} screenshots && git --git-dir=origin.git cat-file -e ${commit}:${file}`,
        );
    }

    it('keeps both sets of pictures reachable when the machines publish at once', () => {
        approveStep(thinkpad, '9.0');
        approveStep(tsm, '9.1');
        const result = next(thinkpad, '9.0', '', {
            RACE_ON: ':refs/heads/screenshots',
            RACE_GIT: commandOn(tsm, worktree(tsm, '9.1'), 'bin/step-next 9.1'),
        });
        expect(result.status).toBe(0);

        expectReachablePicture('9.0');

        expectReachablePicture('9.1');
    });

    it('stops instead of linking to pictures GitHub never received', () => {
        approveStep(thinkpad, '9.0');
        writeFile(
            path.join(root, 'origin.git/hooks/update'),
            '#!/bin/sh\n[ "$1" != refs/heads/screenshots ]\n',
            0o755,
        );
        const result = next(thinkpad, '9.0');
        expect(result.status).not.toBe(0);

        expect(result.output).toContain('Could not publish');

        expect(existsSync(path.join(root, 'pulls'))).toBe(false);
    });

    it('closes two finished steps one at a time, then launches the step they unlock once', () => {
        launch(`9.0 --on ${thinkpad} --owns bin`);
        launch(`9.1 --on ${tsm} --owns mockups`);
        approveStep(thinkpad, '9.0');
        approveStep(tsm, '9.1');
        const before = on(tsm, worktree(tsm, '9.1'), 'git rev-parse HEAD');

        const first = next(thinkpad, '9.0', '--close', { RACE_MERGE: closeOn(tsm, '9.1') });
        expect(first.status).toBe(0);

        const refused = readFileSync(path.join(root, 'race-output'), 'utf8');
        expect(refused).toContain(`Step 9.0 is closing on ${thinkpad}`);

        expect(on(tsm, worktree(tsm, '9.1'), 'git rev-parse HEAD')).toBe(before);

        expect(existsSync(path.join(root, 'pulls', branchOf('9.1')))).toBe(false);

        // The first close moved the milestone, so the second step has to take it in.
        expect(launch(`9.2 --on ${thinkpad} --owns app`).output).toContain('waits for 9.1');

        expect(next(tsm, '9.1', '--close').output).toContain('has moved');

        on(tsm, worktree(tsm, '9.1'), `git fetch --quiet && git merge --quiet origin/${milestone}`);
        expect(next(tsm, '9.1', '--close').status).toBe(0);

        expectReachablePicture('9.0');

        expectReachablePicture('9.1');

        expect(originRefs('refs/sheet-steps refs/sheet-locks')).toBe('');

        expect(launch(`9.2 --on ${thinkpad} --owns app`).output).toContain('Prompt:');

        expect(launch(`9.2 --on ${thinkpad} --owns app`).output).toContain('already active');
    });

    it('releases the lock when a merge fails', () => {
        approveStep(tsm, '9.1');
        const listLocks = `git --git-dir=${root}/origin.git for-each-ref refs/sheet-locks`;
        const result = next(tsm, '9.1', '--close', { MERGE_FAILS: '1', RACE_MERGE: listLocks });
        expect(result.status).not.toBe(0);

        expect(readFileSync(path.join(root, 'race-output'), 'utf8')).toContain(milestone);

        expect(originRefs('refs/sheet-locks')).toBe('');
    });

    it('merges on retry, even when another branch already has the closing commit', () => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        approveStep(tsm, '9.1');
        next(tsm, '9.1', '--close', { MERGE_FAILS: '1' });
        on(tsm, worktree(tsm, '9.1'), 'git push --quiet origin HEAD:refs/heads/backup-step');
        expect(next(tsm, '9.1', '--close').status).toBe(0);

        const closing = on(tsm, worktree(tsm, '9.1'), 'git rev-parse HEAD');
        shell(root, `git --git-dir=origin.git merge-base --is-ancestor ${closing} ${milestone}`);
        expect(originRefs(`refs/sheet-steps refs/heads/${branchOf('9.1')}`)).toBe('');
    });

    it('lets the machine whose close was killed finish it, and nobody else', () => {
        approveStep(thinkpad, '9.0');
        approveStep(tsm, '9.1');
        next(tsm, '9.1', '--close', { RACE_MERGE: killScript });
        expect(next(thinkpad, '9.0', '--close').output).toContain(`Step 9.1 is closing on ${tsm}`);

        expect(next(tsm, '9.1', '--close').status).toBe(0);

        expect(originRefs('refs/sheet-locks')).toBe('');
    });

    it.each([
        ['before updating the local milestone', `fetch origin ${milestone}`],
        ['before deleting the branch and record', '--delete'],
    ])('finishes a close that was killed after merging, %s', (_case, command) => {
        launch(`9.1 --on ${tsm} --owns mockups`);
        approveStep(tsm, '9.1');
        next(tsm, '9.1', '--close', { RACE_ON: command, RACE_GIT: killScript });
        const merged = shell(root, `git --git-dir=origin.git rev-parse ${milestone}`);
        expect(originRefs('refs/sheet-steps refs/sheet-locks').split('\n')).toHaveLength(2);

        expect(next(tsm, '9.1', '--close').status).toBe(0);

        expect(originRefs(`refs/sheet-steps refs/sheet-locks refs/heads/${branchOf('9.1')}`)).toBe(
            '',
        );

        // It didn't merge or publish anything again.
        expect(shell(root, `git --git-dir=origin.git rev-parse ${milestone}`)).toBe(merged);

        expect(on(tsm, clone(tsm), `git rev-parse ${milestone}`)).toBe(merged);

        expect(next(tsm, '9.1', '--close').output).toContain('is already closed');

        expect(originRefs('refs/sheet-locks')).toBe('');
    });
});
