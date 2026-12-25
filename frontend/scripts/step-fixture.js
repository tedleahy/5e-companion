// cspell:words NOSYSTEM esac
// What the tests of the sheet build's scripts share: a repository with the real scripts in it, a bare
// repository standing in for GitHub, and stand-ins for the commands that would leave the computer.
const { spawnSync } = require('node:child_process');
const { cpSync, mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const repository = path.resolve(__dirname, '../..');
const sheet = 'docs/sheet-build';
const repositoryUrl = 'https://github.example.com/team/fixture';
// The gh stand-in uses this directly, because step-machines.test.js puts its own git on the PATH.
const realGit = run('bash', ['-c', 'type -P git']);

/** Writes a file and creates its folder. */
function writeFile(file, content, mode) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content, { mode });
}

/** Runs a command that has to work, and returns what it printed. */
function run(command, args, options = {}) {
    const result = spawnSync(command, args, { ...options, encoding: 'utf8' });
    if (result.status !== 0) {
        throw new Error(`${command} ${args.join(' ')}\n${result.stderr || result.error}`);
    }
    return result.stdout.trim();
}

/**
 * The environment variables that keep a script inside the fixture: its own home and Git settings, the
 * home's stand-ins first on the PATH, and no Git remotes beyond this computer.
 * @param root - The fixture's folder, which holds origin.git and the pull requests.
 * @param home - The home folder. Stand-ins go in its stubs folder and record their calls in it.
 */
function isolatedEnvironment(root, home) {
    return {
        HOME: home,
        XDG_CONFIG_HOME: path.join(home, '.config'),
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_ALLOW_PROTOCOL: 'file',
        PATH: `${path.join(home, 'stubs')}${path.delimiter}${process.env.PATH}`,
        ROOT: root,
        CALLS: path.join(home, 'calls'),
    };
}

/**
 * Creates origin.git and a repository with the milestone pushed to it. The repository has the real step
 * scripts and templates, and a bin/check-step that keeps a report like the real one's and records each
 * run. CHECK_STATUS sets its exit status, and CHECK_FRONTEND the frontend result that it prints.
 * @param root - The fixture's folder.
 * @param milestone - The milestone branch, which is left checked out.
 * @param files - The suite's own files to commit, by path. Those in bin are made executable.
 * @returns The repository's path.
 */
function createRepository(root, milestone, files) {
    const main = path.join(root, 'main');
    for (const file of [
        'bin/step-next',
        'bin/step-launch',
        'bin/sheet-records.sh',
        'bin/antigravity-usage',
        `${sheet}/templates`,
    ]) {
        cpSync(path.join(repository, file), path.join(main, file), { recursive: true });
    }
    const checkStep = `#!/usr/bin/env bash
printf 'check-step %s %s\\n' "$*" "$PWD" >> "$CALLS"
report=$(git rev-parse --path-format=absolute --git-path sheet-checks)/$1/full.log
mkdir -p "\${report%/*}"
printf '%s\\n' "Report: $report" 'Scope: passed' "Frontend: \${CHECK_FRONTEND:-passed}" \\
    'Accessibility: passed' 'Smoke test: passed' 'Backend: skipped, no backend changes' \\
    'Size: 42 lines added.' | tee "$report"
exit "\${CHECK_STATUS:-0}"
`;
    for (const [file, content] of Object.entries({ 'bin/check-step': checkStep, ...files })) {
        writeFile(path.join(main, file), content, file.startsWith('bin/') ? 0o755 : undefined);
    }
    const env = { ...process.env, ...isolatedEnvironment(root, root) };
    const git = (...args) => run('git', args, { cwd: main, env });
    run('git', ['init', '--bare', path.join(root, 'origin.git')], { env });
    git('init', '-b', milestone);
    git('config', 'user.name', 'Step tests');
    git('config', 'user.email', 'step-tests@example.com');
    git('add', '.');
    git('commit', '-m', 'Fixture base');
    git('remote', 'add', 'origin', path.join(root, 'origin.git'));
    git('push', 'origin', milestone);
    return main;
}

/** Adds a stand-in for a command to a home folder. It records each call, then runs the body. */
function addStub(home, name, body) {
    writeFile(
        path.join(home, 'stubs', name),
        `#!/usr/bin/env bash
printf '${name} %s %s\\n' "$*" "$PWD" >> "$CALLS"
${body}
`,
        0o755,
    );
}

/**
 * Adds stand-ins for claude and gh to a home folder. CLAUDE_USAGE_FAILS makes claude fail. The gh one
 * keeps each pull request's description in the fixture's pulls folder, by branch, and ends its URL with
 * the branch. It merges into origin.git, where these variables act:
 * - RACE_MERGE is a command to run just before the first merge.
 * - MERGE_FAILS stops the merge.
 * - MILESTONE_GONE deletes the milestone after it, so the fetch that follows fails.
 * @param home - The home folder.
 * @param milestone - The branch that pull requests merge into.
 */
function addServiceStubs(home, milestone) {
    addStub(
        home,
        'claude',
        `[[ "$*" == '-p /usage' ]] || exit 98
[[ -z "\${CLAUDE_USAGE_FAILS:-}" ]] || exit 1
printf '%s\\n' 'Current session: 25% used · 1h 1m of 5h' 'Current week (all models): 2% used · day 1 of 7'`,
    );
    addStub(
        home,
        'gh',
        `set -eu
origin="${realGit} --git-dir=$ROOT/origin.git"
url=${repositoryUrl}/pull/
case "$1 $2" in
    "repo view") echo '${repositoryUrl}' ;;
    "pr list") if [[ -f "$ROOT/pulls/$4" ]]; then echo "$url$4"; fi ;;
    "pr create"|"pr edit")
        if [[ "$2" == edit ]]; then branch=\${3#"$url"}; fi
        while [[ "$1" != --body-file ]]; do
            if [[ "$1" == --head ]]; then branch=$2; fi
            shift
        done
        # The head must be on the local bare remote before the PR can be opened or described.
        $origin rev-parse --verify "refs/heads/$branch" > "$ROOT/pushed-head"
        mkdir -p "$(dirname "$ROOT/pulls/$branch")"
        cp "$2" "$ROOT/pulls/$branch"
        echo "$url$branch" ;;
    "pr merge")
        if [[ -n "\${RACE_MERGE:-}" ]] && mkdir "$ROOT/raced" 2>/dev/null; then
            bash -c "$RACE_MERGE" > "$ROOT/race-output" 2>&1 || true
        fi
        [[ -z "\${MERGE_FAILS:-}" ]] || exit 1
        # GitHub merges whatever has no conflicts, even when the milestone has moved.
        tree=$($origin merge-tree --write-tree ${milestone} "$6")
        merge=$($origin -c user.name=GitHub -c user.email=github@example.com \\
            commit-tree "$tree" -p ${milestone} -p "$6" -m "Merge $3")
        $origin update-ref refs/heads/${milestone} "$merge"
        [[ -z "\${MILESTONE_GONE:-}" ]] || $origin update-ref -d refs/heads/${milestone} ;;
    *) exit 98 ;;
esac`,
    );
}

module.exports = {
    addServiceStubs,
    addStub,
    createRepository,
    isolatedEnvironment,
    repositoryUrl,
    run,
    sheet,
    writeFile,
};
