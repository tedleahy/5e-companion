// cspell:words NOSYSTEM
const { spawnSync } = require('node:child_process');
const {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const repository = path.resolve(__dirname, '../..');
const id = '0.2c';
const milestone = 'feature/sheet-m0';
const runs = 'docs/sheet-build/runs';
const diagnosis = `docs/sheet-build/diagnoses/${id}.md`;
const diagnosisTemplate = 'docs/sheet-build/templates/diagnosis-prompt.md';
const reviewPath = `docs/sheet-build/reviews/${id}-round-1.md`;
const clockStart = Date.parse('2026-12-06T15:04:05Z') / 1000;
const opus = 'Opus 5.5';
const sol = 'GPT-6.2 Sol';
const grok = 'Grok 4.7';
const build = 'build, round 1';
const review = 'review, round 1';
const reason = 'approve the step, then run bin/step-next 0.2c --close';
const feedback =
    'The check failed after the last build, so this is the same round again.\nOne & two failed.';
const agents = ['claude', 'codex', 'cursor-agent'];
let fixture;

beforeEach(() => {
    const root = mkdtempSync(path.join(tmpdir(), 'step-run-'));
    const home = path.join(root, 'home');
    const stubs = path.join(root, 'stubs');
    fixture = {
        root,
        main: path.join(root, 'main'),
        runner: path.join(root, 'runner'),
        driver: path.join(stubs, 'stub'),
        env: {
            ...process.env,
            HOME: home,
            XDG_CONFIG_HOME: path.join(home, '.config'),
            GIT_CONFIG_NOSYSTEM: '1',
            LC_ALL: 'C',
            TZ: 'UTC',
            PATH: `${stubs}${path.delimiter}${process.env.PATH}`,
            STEP_FIXTURE: root,
            STEP_FIXTURE_PATH: process.env.PATH,
        },
    };
    mkdirSync(home);
    mkdirSync(stubs);
    writeFixture('clock', String(clockStart));
    planAgents();

    git(root, 'init', '-b', milestone, fixture.main);
    git(fixture.main, 'config', 'user.name', 'Step tests');
    git(fixture.main, 'config', 'user.email', 'step-tests@example.com');
    const files = ['.gitignore', 'bin/step-next', diagnosisTemplate].filter((file) => {
        const source = path.join(repository, file);
        if (!existsSync(source)) return false;
        const target = path.join(fixture.main, file);
        mkdirSync(path.dirname(target), { recursive: true });
        copyFileSync(source, target);
        return true;
    });
    git(fixture.main, 'add', '--', ...files);
    git(fixture.main, 'commit', '-m', 'Fixture base');
    git(fixture.main, 'worktree', 'add', '--detach', fixture.runner, milestone);

    // Each stub uses its executable name to select a response. The log preserves argument boundaries.
    writeFileSync(fixture.driver, `#!${process.execPath}\n${stubProgram}`, {
        mode: 0o755,
    });
    for (const tool of [
        ...agents,
        'date',
        'mise',
        'notify-send',
        'timeout',
        'systemctl',
        'systemd-run',
    ]) {
        symlinkSync(fixture.driver, path.join(stubs, tool));
    }
});

afterEach(() => {
    rmSync(fixture.root, { recursive: true, force: true });
});

/** Runs in the temporary checkout, with fixture-controlled tools on PATH. */
function runCommand(cwd, command, args) {
    const result = spawnSync(command, args, {
        cwd,
        env: fixture.env,
        encoding: 'utf8',
        input: 'The runner has input, but its agents should get /dev/null.\n',
        timeout: 8000,
    });
    // A command that exits without reading its input, as git does, can leave Node writing to a
    // closed pipe. The command still ran, and its status and output are still in the result.
    if (result.error && result.error.code !== 'EPIPE') throw result.error;
    return result;
}

function git(cwd, ...args) {
    const result = runCommand(cwd, 'git', args);
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout.trim();
}

function writeFixture(file, text) {
    writeFileSync(path.join(fixture.root, file), text);
}

function read(file) {
    return existsSync(file) ? readFileSync(file, 'utf8').trimEnd() : null;
}

function planAgents(...attempts) {
    writeFixture('agents.json', JSON.stringify(attempts));
}

function stage(label, model, prompt = 'Continue the fixture step.', run) {
    return {
        stdout: [
            `Next: ${label}`,
            `Model: ${model}`,
            ...(run ? [`Run: ${run}`] : []),
            'Prompt:',
            prompt,
            '',
        ].join('\n'),
    };
}

function waiting(why = reason) {
    return { stdout: `Next: you\nWhy: ${why}\n` };
}

/**
 * @param response - The initial scripted step-next output and exit status.
 * @param options.id - The step ID to put in the worktree's branch name.
 * @param options.installed - Whether to create frontend/node_modules before the tick.
 */
function makeStep(response, { id: stepId = id, installed = true } = {}) {
    const worktree = path.join(fixture.root, `step-${stepId}`);
    git(fixture.main, 'worktree', 'add', '-b', `sheet-m0/${stepId}-fixture`, worktree, milestone);
    writeFixture(`step-${stepId}.json`, JSON.stringify(response));
    for (const command of ['step-next', 'setup']) {
        copyFileSync(fixture.driver, path.join(worktree, 'bin', command));
    }
    git(worktree, 'add', '--', 'bin/setup', 'bin/step-next');
    git(worktree, 'commit', '-m', 'Install step stubs', '--', 'bin/setup', 'bin/step-next');
    if (installed) mkdirSync(path.join(worktree, 'frontend/node_modules'), { recursive: true });
    return worktree;
}

function tick(lock) {
    const script = 'bin/step-next';
    const result = lock
        ? runCommand(fixture.runner, 'flock', [lock, script, '--run'])
        : runCommand(fixture.runner, script, ['--run']);
    if (result.status !== 0) {
        throw new Error(
            `step-next --run exited ${result.status}\n${result.stderr}${result.stdout}`,
        );
    }
}

function calls(...tools) {
    const log = read(path.join(fixture.root, 'calls'));
    return log
        ? log
              .split('\n')
              .map(JSON.parse)
              .filter(({ tool }) => tools.includes(tool))
        : [];
}

function agentCalls() {
    return calls(...agents);
}

function notices(title) {
    return calls('notify-send')
        .map(({ args }) => args)
        .filter(([subject]) => subject === title)
        .map(([, message]) => message);
}

function state(worktree, file) {
    return read(path.join(worktree, runs, worktree === fixture.runner ? file : `${id}/${file}`));
}

function expectFlag(args, flag, value) {
    expect(args).toContain(flag);

    if (value !== undefined) expect(args[args.indexOf(flag) + 1]).toBe(value);
}

function seconds(duration) {
    const [, amount, unit] = /^(\d+)([smh]?)$/.exec(duration) ?? [];
    return Number(amount) * ({ h: 3600, m: 60 }[unit] ?? 1);
}

function expectTimeout({ args }, tool, limit) {
    expect(seconds(args[args.indexOf(tool) - 1])).toBe(limit);

    expect(seconds(args[args.indexOf('-k') + 1])).toBe(60);
}

// Keep this as source text so Jest's Babel transforms cannot add imports to the standalone stub.
const stubProgram = String.raw`
    const {
        appendFileSync,
        mkdirSync,
        readFileSync,
        readlinkSync,
        writeFileSync,
    } = require('node:fs');
    const { spawnSync } = require('node:child_process');
    const { basename, dirname, join } = require('node:path');
    const [executable, ...args] = process.argv.slice(1);
    const tool = basename(executable);
    const cwd = process.cwd();
    const root = process.env.STEP_FIXTURE;
    const stepFile = join(root, basename(cwd) + '.json');
    const agentFile = join(root, 'agents.json');
    const clock = join(root, 'clock');
    const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
    const save = (file, data) => writeFileSync(file, JSON.stringify(data));

    function run(command, parameters, env = process.env) {
        const result = spawnSync(command, parameters, { env, stdio: 'inherit' });
        if (result.error) throw result.error;
        return result.status ?? 1;
    }

    function commit(message) {
        const status = run('git', ['commit', '--quiet', '--allow-empty', '-m', message, '--only']);
        if (status !== 0) throw new Error('Could not commit fixture progress');
    }

    appendFileSync(
        join(root, 'calls'),
        JSON.stringify({ tool, cwd, args, stdin: readlinkSync('/proc/self/fd/0') }) + '\n',
    );
    switch (tool) {
        case 'step-next': {
            if (args.length !== 1 || 'step-' + args[0] !== basename(cwd)) {
                throw new Error('Wrong step ID in ' + cwd + ': ' + args.join(' '));
            }
            const response = json(stepFile);
            if (response.commit) {
                commit(response.commit);
                delete response.commit;
                save(stepFile, response);
            }
            if (response.stdout) process.stdout.write('Step ' + args[0] + ': Fixture\n' + response.stdout);
            process.stderr.write(response.stderr ?? '');
            process.exitCode = response.status ?? 0;
            break;
        }
        case 'setup':
            mkdirSync(join(cwd, 'frontend/node_modules'), { recursive: true });
            break;
        case 'mise':
            if (args[0] !== 'exec' || args[1] !== '--') throw new Error('Expected mise exec --');
            process.exitCode = run(args[2], args.slice(3));
            break;
        case 'date': {
            // Use GNU date for formatting, with the fixture clock as the default input time.
            const explicitDate = args.some((arg) => arg === '-d' || arg.startsWith('--date'));
            const clockArgs = explicitDate ? [] : ['-d', '@' + readFileSync(clock, 'utf8')];
            process.exitCode = run('date', [...clockArgs, ...args], {
                ...process.env,
                PATH: process.env.STEP_FIXTURE_PATH,
            });
            break;
        }
        case 'timeout': {
            const index = args.findIndex((arg) =>
                ['claude', 'codex', 'cursor-agent'].includes(arg),
            );
            if (index < 0) throw new Error('Expected a fixture agent under timeout');
            process.exitCode = run(args[index], args.slice(index + 1));
            break;
        }
        case 'notify-send':
            break;
        case 'claude':
        case 'codex':
        case 'cursor-agent': {
            const attempts = json(agentFile);
            const attempt = attempts.shift();
            if (!attempt) throw new Error('Unexpected ' + tool + ' invocation');
            save(agentFile, attempts);

            const session = attempt.session ?? 'fixture-session';
            const init =
                tool === 'codex'
                    ? { type: 'thread.started', thread_id: session }
                    : { type: 'system', subtype: 'init', session_id: session };
            console.log(JSON.stringify(init));
            if (attempt.stderr) console.error(attempt.stderr);
            if (attempt.advance)
                writeFileSync(clock, String(Number(readFileSync(clock, 'utf8')) + attempt.advance));
            if (attempt.commit) commit(attempt.commit);
            if (attempt.next) save(stepFile, attempt.next);
            if (attempt.diagnosis) {
                const file = join(cwd, attempt.diagnosis);
                mkdirSync(dirname(file), { recursive: true });
                writeFileSync(file, 'The build kept failing.\n');
                writeFileSync(join(cwd, 'notes.txt'), 'Independently staged work.\n');
                if (run('git', ['add', '--', 'notes.txt']) !== 0)
                    throw new Error('Could not stage fixture notes');
            }
            process.exitCode = attempt.status ?? 0;
            break;
        }
        default:
            throw new Error('Unexpected ' + tool + ' invocation');
    }
`;

describe('step runner commands', () => {
    it.each([
        { label: 'build, round 3 (escalation)', model: opus, tool: 'claude', hours: 2 },
        { label: build, model: grok, tool: 'cursor-agent', hours: 2 },
        { label: 'tests', model: sol, tool: 'codex', hours: 1 },
        {
            label: review,
            model: sol,
            tool: 'codex',
            hours: 1,
            run: `codex exec -s read-only -o ${reviewPath}`,
        },
    ])('starts $model for $label in the step worktree', ({ label, model, tool, hours, run }) => {
        const prompt = 'Run this step.\nPreserve spaces & newlines.';
        const worktree = makeStep(stage(label, model, prompt, run));
        planAgents({});

        tick();

        expect(agentCalls()).toEqual([
            expect.objectContaining({ tool, cwd: worktree, stdin: '/dev/null' }),
        ]);

        const [{ args }] = agentCalls();
        expectTimeout(calls('timeout')[0], tool, hours * 3600);

        expect(args.at(-1)).toBe(prompt);

        const gitDir = git(worktree, 'rev-parse', '--path-format=absolute', '--git-common-dir');
        if (tool === 'codex') {
            expect(args[0]).toBe('exec');

            expectFlag(args, '--json');

            expectFlag(args, '-m', 'gpt-6.2-sol');

            expectFlag(args, '-c', 'model_reasoning_effort=high');

            expectFlag(args, '-C', worktree);

            expectFlag(args, '-s', run ? 'read-only' : 'workspace-write');

            if (run) expectFlag(args, '-o', path.join(worktree, reviewPath));
            else expectFlag(args, '--add-dir', gitDir);
        } else {
            expectFlag(args, '-p');

            expectFlag(args, '--output-format', 'stream-json');
            if (tool === 'claude') {
                expectFlag(args, '--model', 'claude-opus-5-5');

                expectFlag(args, '--effort', 'high');

                expectFlag(args, '--verbose');

                expectFlag(args, '--permission-mode', 'acceptEdits');

                expectFlag(args, '--add-dir', gitDir);

                expectFlag(args, '--settings');
            } else {
                expectFlag(args, '--model', 'grok-4.7-high-fast');
                // --force takes Cursor's shell commands and edits out of its sandbox.
                expect(args).not.toContain('--force');

                expectFlag(args, '--trust');

                expectFlag(args, '--sandbox', 'enabled');

                expectFlag(args, '--workspace', worktree);
            }
        }
    });

    it('saves stdout and stderr with the UTC timestamp and stage name and keeps Git clean', () => {
        const worktree = makeStep(stage('build, round 3 (escalation)', opus));
        planAgents({ advance: 5, stderr: 'Agent diagnostic' });

        tick();

        const name = '20261206T150405Z-build-round-3-escalation-claude';
        expect(state(worktree, `${name}.jsonl`)).toBe(
            '{"type":"system","subtype":"init","session_id":"fixture-session"}',
        );

        expect(state(worktree, `${name}.err`)).toBe('Agent diagnostic');

        expect(git(worktree, 'status', '--porcelain')).toBe('');
    });

    it('runs setup through mise only for a worktree missing node_modules', () => {
        const missing = makeStep(stage(build, opus), { installed: false });
        const installed = makeStep(stage(build, opus), { id: '0.3' });
        planAgents({});

        tick();

        expect(calls('mise')).toEqual([
            expect.objectContaining({ cwd: missing, args: ['exec', '--', 'bin/setup'] }),
        ]);

        expect(calls('setup').map(({ cwd }) => cwd)).toEqual([missing]);

        expect(calls('step-next').map(({ cwd }) => cwd)).toContain(installed);
    });

    it('exits without inspecting steps when the runner lock is held', () => {
        makeStep(stage(build, opus));
        const lock = path.join(fixture.runner, runs, 'run.lock');
        mkdirSync(path.dirname(lock), { recursive: true });

        tick(lock);

        expect(calls('step-next', ...agents)).toEqual([]);
    });

    it('exits without inspecting steps when the timer is stopped', () => {
        makeStep(stage(build, opus));
        const marker = path.join(fixture.runner, runs, 'timer-stopped');
        mkdirSync(path.dirname(marker), { recursive: true });
        writeFileSync(marker, 'Stopped by a previous tick.\n');

        tick();

        expect(calls('step-next', ...agents)).toEqual([]);
    });

    it('refuses an ID with --run while accepting the standalone mode', () => {
        makeStep(stage(build, opus));
        const result = runCommand(fixture.runner, 'bin/step-next', [id, '--run']);

        expect(result.status).not.toBe(0);

        expect(calls('step-next', ...agents)).toEqual([]);

        // A parser without a --run mode rejects both forms.
        planAgents({});
        tick();

        expect(agentCalls()).toHaveLength(1);
    });
});

describe('step runner progression', () => {
    it('runs the next stage in the same tick and notifies only once when the owner is needed', () => {
        const worktree = makeStep(stage('tests', sol));
        planAgents(
            { next: { ...stage(build, opus), commit: `test(${id}): add the failing tests` } },
            { commit: 'Finish the build', next: waiting() },
        );

        tick();

        expect(agentCalls().map(({ tool, cwd }) => [tool, cwd])).toEqual([
            ['codex', worktree],
            ['claude', worktree],
        ]);

        expect(notices(`Step ${id}`)).toEqual([expect.stringContaining(reason)]);

        tick();

        expect(agentCalls()).toHaveLength(2);

        expect(notices(`Step ${id}`)).toEqual([expect.stringContaining(reason)]);
    });

    it('notifies once about a full owner queue and starts no agent', () => {
        makeStep(stage(build, opus));
        makeStep(waiting('approve the brief'), { id: '0.3' });
        makeStep(waiting('approve the step'), { id: '0.4' });

        tick();
        tick();

        expect(agentCalls()).toEqual([]);

        expect(notices('Sheet build')).toEqual([expect.stringMatching(/queue.*full/i)]);
    });

    it('resumes a build with the session ID and check feedback, then starts the review', () => {
        const worktree = makeStep(stage(build, opus));
        planAgents(
            {
                session: 'build-session',
                commit: 'Build with failing check',
                next: stage(build, opus, `Original prompt\n\n${feedback}`),
            },
            {
                session: 'build-session',
                commit: 'Fix the check',
                next: stage(
                    review,
                    sol,
                    'Review the fix.',
                    `codex exec -s read-only -o ${reviewPath}`,
                ),
            },
            {},
        );

        tick();

        expect(agentCalls().map(({ tool }) => tool)).toEqual(['claude', 'claude', 'codex']);

        const [, resumed] = agentCalls();
        expectFlag(resumed.args, '--resume', 'build-session');

        expect(resumed.args.at(-1)).toBe(feedback);

        expectTimeout(calls('timeout')[1], 'claude', 7200);

        expect(state(worktree, '20261206T150405Z-build-round-1-claude-resume.jsonl')).toContain(
            'build-session',
        );
    });

    it('stops and skips a build whose check still fails after its one resume', () => {
        const worktree = makeStep(stage(build, grok));
        planAgents(
            {
                session: 'cursor-session',
                commit: 'Build with failing check',
                next: stage(build, grok, feedback),
            },
            {},
        );

        tick();

        expect(agentCalls().map(({ tool }) => tool)).toEqual(['cursor-agent', 'cursor-agent']);

        expectFlag(agentCalls()[1].args, '--resume', 'cursor-session');

        expect(state(worktree, 'stopped')).toMatch(/resume|resuming/i);

        expect(notices(`Step ${id}`)).toEqual([expect.stringContaining(`${runs}/${id}/stopped`)]);

        const inspected = calls('step-next').length;
        tick();

        expect(agentCalls()).toHaveLength(2);

        expect(calls('step-next')).toHaveLength(inspected);
    });

    it('stops a step if its own step-next fails and includes the output in the notification', () => {
        const worktree = makeStep({ status: 2, stderr: 'Broken stage selection.' });

        tick();

        expect(state(worktree, 'stopped')).toContain('Broken stage selection.');

        expect(notices(`Step ${id}`)).toEqual([expect.stringContaining('Broken stage selection.')]);

        expect(agentCalls()).toEqual([]);
    });
});

describe('step runner retries and stops', () => {
    it('retries a quick exit on the next tick without counting it as a failed attempt', () => {
        const worktree = makeStep(stage(build, opus));
        makeStep(stage(build, grok), { id: '0.10' });
        planAgents({ advance: 5, status: 1 }, { advance: 5, status: 1 });

        tick();

        expect(agentCalls().map(({ cwd }) => cwd)).toEqual([worktree]);

        expect(state(worktree, 'failed-attempts')).toBeNull();

        tick();

        expect(agentCalls().map(({ cwd }) => cwd)).toEqual([worktree, worktree]);

        expect(state(worktree, 'failed-attempts')).toBeNull();
    });

    it('resets the failure count and stalled clock when a stage makes a commit', () => {
        const worktree = makeStep(stage(build, opus));
        planAgents(
            { advance: 61 },
            { advance: 61, commit: 'Make progress' },
            { advance: 1 },
            { advance: 61 },
        );

        tick();

        expect(state(worktree, 'failed-attempts')).toBe('1');

        expect(state(fixture.runner, 'stalled-since')).not.toBeNull();

        tick();

        expect(state(worktree, 'failed-attempts')).toBeNull();

        expect(Number(state(fixture.runner, 'stalled-since'))).toBeGreaterThan(clockStart + 61);

        tick();

        expect(state(worktree, 'failed-attempts')).toBe('1');

        expect(state(fixture.runner, 'timer-stopped')).toBeNull();
    });

    it.each([
        ['commits the diagnosis alone', diagnosis],
        ['reports a missing diagnosis', undefined],
    ])('stops the timer after three failed attempts and %s', (_, report) => {
        const worktree = makeStep(stage(build, grok));
        const originalHead = git(worktree, 'rev-parse', 'HEAD');
        planAgents({ advance: 61 }, { advance: 61 }, { advance: 61 }, { diagnosis: report });

        tick();

        expect(state(worktree, 'failed-attempts')).toBe('1');

        tick();

        expect(state(worktree, 'failed-attempts')).toBe('2');

        tick();

        expect(state(fixture.runner, 'timer-stopped')).toMatch(/three|3/i);

        expect(state(worktree, 'failed-attempts')).toBeNull();

        expect(agentCalls().map(({ tool }) => tool)).toEqual([
            'cursor-agent',
            'cursor-agent',
            'cursor-agent',
            'claude',
        ]);

        const { args, cwd } = agentCalls().at(-1);
        expect(cwd).toBe(worktree);

        expectFlag(args, '--model', 'claude-opus-5-5');

        expectTimeout(calls('timeout').at(-1), 'claude', 3600);

        expect(args.at(-1)).toContain(`docs/sheet-build/runs/${id}/`);

        expect(args.at(-1)).toContain(diagnosis);

        if (report) {
            expect(git(worktree, 'log', '-1', '--format=%s')).toBe(
                `docs(${id}): diagnose the stop`,
            );

            expect(git(worktree, 'diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD')).toBe(
                diagnosis,
            );

            expect(git(worktree, 'diff', '--cached', '--name-only')).toBe('notes.txt');

            expect(notices('Sheet build')).toContainEqual(expect.stringContaining(diagnosis));
        } else {
            expect(git(worktree, 'rev-parse', 'HEAD')).toBe(originalHead);

            expect(notices('Sheet build')).toContainEqual(expect.stringMatching(/no diagnosis/i));
        }
    });

    it('stops the timer after a day without progress without running a diagnosis', () => {
        makeStep(stage(build, opus));
        planAgents({ advance: 1, status: 1 }, { advance: 86401, status: 1 });

        tick();

        expect(state(fixture.runner, 'timer-stopped')).toBeNull();

        tick();

        expect(state(fixture.runner, 'timer-stopped')).toMatch(/day|24 hours/i);

        expect(agentCalls()).toHaveLength(2);

        expect(notices('Sheet build')).toContainEqual(expect.stringMatching(/day|24 hours/i));
    });

    it('starts a fresh build session after the timed-out build committed progress', () => {
        const prompt = 'Continue the same build round.';
        makeStep(stage(build, opus, prompt));
        planAgents(
            { session: 'timed-out-build', status: 124, advance: 7200, commit: 'Partial build' },
            { advance: 1 },
        );

        tick();

        expect(agentCalls().map(({ tool }) => tool)).toEqual(['claude', 'claude']);

        expect(agentCalls()[1].args).not.toContain('--resume');

        expect(agentCalls()[1].args.at(-1)).toBe(prompt);
    });

    it('stops when the tests agent hits its time limit and asks the owner to inspect the tests', () => {
        const worktree = makeStep(stage('tests', sol));
        planAgents({ status: 137, advance: 3600 });

        tick();

        expect(state(worktree, 'stopped')).toMatch(/tests/i);

        expect(notices(`Step ${id}`)).toContainEqual(expect.stringMatching(/uncommitted tests/i));

        expect(agentCalls()).toHaveLength(1);
    });
});
