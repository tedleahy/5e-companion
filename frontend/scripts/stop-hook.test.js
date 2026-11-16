const { spawnSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const repository = path.resolve(__dirname, '../..');
const hook = path.join(repository, '.claude/hooks/check-step.sh');
let directory;

beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'stop-hook-'));
    mkdirSync(path.join(directory, 'bin'));
    writeFileSync(
        path.join(directory, 'bin/check-step'),
        `#!/usr/bin/env bash
printf '%s\\n' "$@" > "$CLAUDE_PROJECT_DIR/calls"
echo 'Check output from stdout'
echo 'Check output from stderr' >&2
exit "\${CHECK_STATUS:-0}"
`,
        { mode: 0o755 },
    );
});

afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
});

/** Runs the real hook with Claude's event input and an isolated checker. */
function runHook(active = false, status = 1) {
    // A missing hook must not masquerade as a successful test of failure handling.
    readFileSync(hook);
    const result = spawnSync('bash', [hook], {
        cwd: directory,
        env: { ...process.env, CLAUDE_PROJECT_DIR: directory, CHECK_STATUS: String(status) },
        input: JSON.stringify({ stop_hook_active: active }),
        encoding: 'utf8',
        timeout: 10000,
    });
    if (result.error) throw result.error;
    let calls = '';
    try {
        calls = readFileSync(path.join(directory, 'calls'), 'utf8');
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
    return { ...result, calls };
}

describe('the step Stop hook', () => {
    it('does nothing without a marker', () => {
        expect(runHook()).toMatchObject({ status: 0, calls: '', stdout: '', stderr: '' });
    });

    it('blocks a failed check once and sends its output and fix instructions to stderr', () => {
        writeFileSync(path.join(directory, '.sheet-step'), ' \n 0.2a \n\t');
        const result = runHook();
        expect(result.status).toBe(2);

        expect(result.calls).toBe('--quick\n0.2a\n');

        expect(result.stdout).toBe('');

        expect(result.stderr).toContain('Check output from stdout');

        expect(result.stderr).toContain('Check output from stderr');

        const instruction = result.stderr.trim().split('\n').at(-1);
        expect(instruction).toMatch(/fix/i);

        expect(instruction).toMatch(/handoff/i);
    });

    it('allows a passing check to stop without printing its output', () => {
        writeFileSync(path.join(directory, '.sheet-step'), '0.2a\n');
        expect(runHook(false, 0)).toMatchObject({
            status: 0,
            calls: '--quick\n0.2a\n',
            stdout: '',
            stderr: '',
        });
    });

    it('does nothing when the stop hook is already active', () => {
        writeFileSync(path.join(directory, '.sheet-step'), '0.2a\n');
        expect(runHook(true)).toMatchObject({ status: 0, calls: '', stdout: '', stderr: '' });
    });

    it('registers one command hook with an explicit timeout of 300 seconds', () => {
        const settings = JSON.parse(
            readFileSync(path.join(repository, '.claude/settings.json'), 'utf8'),
        );
        const hooks = settings.hooks.Stop.flatMap((entry) => entry.hooks);
        expect(hooks).toHaveLength(1);

        expect(hooks[0]).toMatchObject({
            type: 'command',
            command: '"$CLAUDE_PROJECT_DIR"/.claude/hooks/check-step.sh',
            timeout: 300,
        });
    });

    it('ignores the per-worktree marker in git', () => {
        const result = spawnSync('git', ['check-ignore', '.sheet-step'], {
            cwd: repository,
            encoding: 'utf8',
        });
        expect(result.status).toBe(0);

        expect(result.stdout.trim()).toBe('.sheet-step');
    });
});
