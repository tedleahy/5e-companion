// cspell:words NOSYSTEM esac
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
const id = '0.3';
const sheet = 'docs/sheet-build';
const comparison = `${sheet}/comparison/${id}`;
const apiUrl = 'http://127.0.0.1:3933';
const apiToken = 'dev-character-list-token';
const wrongUrl = 'http://127.0.0.1:9';
const wrongToken = 'wrong-token';
const phone = {
    frame: '1',
    mockup: 'character-list',
    route: '/',
    data: 'seeded',
    viewport: '390x812',
};
const desktop = { ...phone, frame: 'd1', viewport: '1440x900' };
const signedOut = { ...phone, frame: '8', env: { EXPO_PUBLIC_API_TOKEN: wrongToken } };
const unavailable = { ...phone, frame: '9', env: { EXPO_PUBLIC_API_URL: wrongUrl } };

// Different one-pixel PNGs let us tell which export produced each app shot.
// cspell:disable
const images = {
    mockup: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==',
    seeded: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgBAAAAwACS/Xd6gAAAABJRU5ErkJggg==',
    signedOut:
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAgAABAAD7+QY5AAAAABJRU5ErkJggg==',
    unavailable:
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgBgAABQAE69OlZgAAAABJRU5ErkJggg==',
};
// cspell:enable
let fixture;

beforeEach(() => {
    const root = mkdtempSync(path.join(tmpdir(), 'compare-frames-'));
    const home = path.join(root, 'home');
    fixture = {
        root,
        pidFiles: [],
        env: {
            ...process.env,
            HOME: home,
            XDG_CONFIG_HOME: path.join(home, '.config'),
            GIT_CONFIG_NOSYSTEM: '1',
            PATH: `${path.join(root, 'stubs')}${path.delimiter}${process.env.PATH}`,
            FIXTURE_ROOT: root,
            CALLS: path.join(root, 'calls'),
            POSTGRES_HOST: '127.0.0.1',
            POSTGRES_PORT: '5432',
            POSTGRES_USER: '5e_companion',
            POSTGRES_PASSWORD: '5e_companion',
        },
    };
    mkdirSync(home);
    git('init', '--quiet');
    write('compose.yaml', readFileSync(path.join(repository, 'compose.yaml')));
    installStubs();
    git('add', 'compose.yaml');
    git(
        '-c',
        'user.name=Step tests',
        '-c',
        'user.email=step-tests@example.com',
        'commit',
        '--quiet',
        '-m',
        'Fixture base',
    );
});

afterEach(() => {
    for (const file of fixture.pidFiles) {
        if (!existsSync(file)) continue;
        const pid = Number(readFileSync(file, 'utf8'));
        if (!Number.isInteger(pid) || pid <= 1) continue;
        try {
            process.kill(pid, 'SIGKILL');
        } catch (error) {
            if (error.code !== 'ESRCH') throw error;
        }
    }
    rmSync(fixture.root, { recursive: true, force: true });
});

function write(file, content, mode) {
    const destination = path.join(fixture.root, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, content, { mode });
}

function installStubs() {
    for (const [name, image] of Object.entries(images)) {
        write(`images/${name}.png`, Buffer.from(image, 'base64'));
    }
    stub(
        'mockups/shoot.sh',
        `printf 'mockup\\t%s\\n' "$*" >> "$CALLS"
if [[ -n "\${QUERY:-}" ]]; then echo "$QUERY $*" >> "$CALLS"; fi
shots="$FIXTURE_ROOT/mockups/shots"
mkdir -p "$shots"
mockup=$1
shift
for frame in "$@"; do
    cp "$FIXTURE_ROOT/images/mockup.png" "$shots/$mockup-$frame.png"
done`,
    );
    stub(
        'frontend/scripts/shoot.sh',
        `printf 'app\\t%s\\t%s\\t%s\\t%s\\n' "$PWD" "$*" "$EXPO_PUBLIC_API_URL" "$EXPO_PUBLIC_API_TOKEN" >> "$CALLS"
image=seeded
if [[ "$EXPO_PUBLIC_API_TOKEN" == '${wrongToken}' ]]; then image=signedOut; fi
if [[ "$EXPO_PUBLIC_API_URL" == '${wrongUrl}' ]]; then image=unavailable; fi
if [[ "$1" == *'?tab=stats' ]]; then image=signedOut; fi
if [[ "$1" == *'?tab=spells' ]]; then image=unavailable; fi
name="$(echo "$1" | tr -c 'a-z0-9-\n' '-' | sed 's/^-*//; s/-*$//')"
name="\${name:-characters}"
mkdir -p shots
for size in 390x812 820x1180 1180x820 1440x900; do
    [[ "$size" == "\${OMIT_VIEWPORT:-}" ]] && continue
    cp "$FIXTURE_ROOT/images/$image.png" "shots/$name-$size.png"
done`,
    );
    stub(
        'stubs/docker',
        `printf 'docker\\t%s\\n' "$*" >> "$CALLS"
case "$*" in
    'compose up -d --wait postgres') ;;
    *) exit 98 ;;
esac`,
    );
    stub(
        'stubs/mise',
        `printf 'mise\\t%s\\t%s\\n' "$PWD" "$*" >> "$CALLS"
# compare-frames also runs the app shoot through mise. Reject anything else.
case "$1 $2 $3" in
    'exec -- bin/rails'|'exec -- node'|'exec -- ./scripts/shoot.sh') ;;
    *) exit 98 ;;
esac
shift 2
exec "$@"`,
    );
    stub(
        'backend/bin/rails',
        `printf 'rails\\t%s\\t%s\\t%s\\n' "$PWD" "$*" "$DATABASE_URL" >> "$CALLS"
case "$*" in
    'db:reset') ;;
    'server -p 3933')
        echo "$$" > "$SERVER_PID_FILE"
        # Keep the PID without holding the comparison's output pipes open.
        exec tail -f /dev/null </dev/null >/dev/null 2>&1 ;;
    *) exit 98 ;;
esac`,
    );
    stub(
        'stubs/curl',
        `printf 'curl\\t%s\\n' "$*" >> "$CALLS"
[[ " $* " == *" ${apiUrl}/up "* ]] || exit 7
# The first readiness check can race the Rails stub writing its PID.
for ((attempt = 0; attempt < 100; attempt++)); do
    [[ -s "$SERVER_PID_FILE" ]] && break
    /usr/bin/sleep 0.01
done
[[ -s "$SERVER_PID_FILE" && "\${API_DOWN:-0}" == 0 ]] || exit 7`,
    );
    // Advance the fake clock so both counted retries and date-based deadlines finish quickly.
    write('clock', '0\n');
    stub(
        'stubs/sleep',
        `printf 'sleep\\t%s\\n' "$*" >> "$CALLS"
read -r seconds < "$FIXTURE_ROOT/clock"
echo "$((seconds + 1))" > "$FIXTURE_ROOT/clock"`,
    );
    stub(
        'stubs/date',
        `printf 'date\\t%s\\n' "$*" >> "$CALLS"
if [[ "$*" == '+%s' ]]; then cat "$FIXTURE_ROOT/clock"; else exec /usr/bin/date "$@"; fi`,
    );
}

function stub(file, body) {
    write(file, `#!/usr/bin/env bash\nset -eu\n${body}\n`, 0o755);
}

function git(...args) {
    const result = spawnSync('git', args, {
        cwd: fixture.root,
        env: fixture.env,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (result.status !== 0) throw new Error(result.stderr || String(result.error));
    return result.stdout;
}

function writeFrames(entries, stepId = id) {
    write(`${sheet}/frames.json`, JSON.stringify({ [stepId]: entries }));
}

/** Runs the real comparison from a subdirectory with its service and screenshot commands stubbed. */
function compare(environment = {}, stepId = id) {
    const script = path.join(fixture.root, 'bin/compare-frames');
    mkdirSync(path.dirname(script), { recursive: true });
    // A missing CLI must fail even when the test expects a nonzero exit status.
    copyFileSync(path.join(repository, 'bin/compare-frames'), script);
    const pidFile = path.join(fixture.root, `server-${fixture.pidFiles.length}.pid`);
    fixture.pidFiles.push(pidFile);
    const result = spawnSync('bash', [script, stepId], {
        cwd: path.join(fixture.root, 'frontend'),
        env: { ...fixture.env, SERVER_PID_FILE: pidFile, ...environment },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 70000,
    });
    if (result.error) throw result.error;
    const log = path.join(fixture.root, 'calls');
    const calls = existsSync(log) ? readFileSync(log, 'utf8').trimEnd().split('\n') : [];
    return { status: result.status, output: result.stdout + result.stderr, calls, pidFile };
}

function comparisonFile(file) {
    return path.join(fixture.root, comparison, file);
}

function serverIsRunning(pid) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        if (error.code !== 'ESRCH') throw error;
        return false;
    }
}

/** Gives the fixture process time to exit after a cleanup signal. */
async function expectServerStopped(pidFile) {
    const pid = Number(readFileSync(pidFile, 'utf8'));
    expect(pid).toBeGreaterThan(1);

    for (let attempt = 0; attempt < 100 && serverIsRunning(pid); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(serverIsRunning(pid)).toBe(false);
}

it('reports that there are no frames for an unlisted step and writes nothing', () => {
    writeFrames([phone], '0.2b');
    const result = compare();
    expect(result.status).toBe(0);

    expect(result.output).toMatch(/\bno\b[^\n]*\b(?:frames|entries|pairs)\b|nothing to compare/i);

    expect(existsSync(path.join(fixture.root, sheet, 'comparison'))).toBe(false);

    expect(result.calls).toEqual([]);
});

it('starts and cleans up the seeded API and groups the mockup screenshots', async () => {
    writeFrames([phone, desktop]);
    const result = compare();
    expect(result.status).toBe(0);

    expect(result.calls.filter((call) => call.startsWith('docker\t'))).toEqual([
        'docker\tcompose up -d --wait postgres',
    ]);

    const backend = path.join(fixture.root, 'backend');
    const rails = result.calls
        .filter((call) => call.startsWith('rails\t'))
        .map((call) => call.split('\t'));
    expect(rails.map((call) => call.slice(0, 3))).toEqual([
        ['rails', backend, 'db:reset'],
        ['rails', backend, 'server -p 3933'],
    ]);

    const databaseUrl = rails[0][3];
    expect(new URL(databaseUrl).pathname).toBe('/5e_companion_comparison');

    expect(rails[1][3]).toBe(databaseUrl);

    expect(result.calls).toContainEqual(
        expect.stringMatching(/^curl\t.*http:\/\/127\.0\.0\.1:3933\/up/),
    );

    const frontend = path.join(fixture.root, 'frontend');
    expect(result.calls.filter((call) => call.startsWith('app\t'))).toEqual([
        `app\t${frontend}\t/\t${apiUrl}\t${apiToken}`,
    ]);

    const mockupCalls = result.calls.filter((call) => call.startsWith('mockup\t'));
    expect(mockupCalls).toHaveLength(1);

    const [mockup, ...frames] = mockupCalls[0].split('\t')[1].split(' ');
    expect(mockup).toBe('character-list');

    expect(frames.sort()).toEqual(['1', 'd1']);

    await expectServerStopped(result.pidFile);
});

it('groups each route and environment and copies its shots before the next export overwrites them', () => {
    const signedOutDesktop = { ...signedOut, frame: 'd8', viewport: desktop.viewport };
    writeFrames([phone, signedOut, unavailable, signedOutDesktop]);
    const result = compare();
    expect(result.status).toBe(0);

    const frontend = path.join(fixture.root, 'frontend');
    expect(result.calls.filter((call) => call.startsWith('app\t')).sort()).toEqual(
        [
            `app\t${frontend}\t/\t${apiUrl}\t${apiToken}`,
            `app\t${frontend}\t/\t${apiUrl}\t${wrongToken}`,
            `app\t${frontend}\t/\t${wrongUrl}\t${apiToken}`,
        ].sort(),
    );

    expect(readFileSync(comparisonFile('1-app.png')).toString('base64')).toBe(images.seeded);

    expect(readFileSync(comparisonFile('8-app.png')).toString('base64')).toBe(images.signedOut);

    expect(readFileSync(comparisonFile('9-app.png')).toString('base64')).toBe(images.unavailable);

    expect(readFileSync(comparisonFile('d8-app.png')).toString('base64')).toBe(images.signedOut);
});

it('captures distinct tab query routes and groups sizes of the same tab', () => {
    const stats = { ...phone, route: '/characters/brenna?tab=stats' };
    const statsDesktop = { ...desktop, route: '/characters/brenna?tab=stats' };
    const spells = { ...phone, frame: '7', route: '/characters/brenna?tab=spells' };
    writeFrames([stats, statsDesktop, spells]);
    const result = compare();
    expect(result.status).toBe(0);

    const frontend = path.join(fixture.root, 'frontend');
    expect(result.calls.filter((call) => call.startsWith('app\t'))).toEqual([
        `app\t${frontend}\t/characters/brenna?tab=stats\t${apiUrl}\t${apiToken}`,
        `app\t${frontend}\t/characters/brenna?tab=spells\t${apiUrl}\t${apiToken}`,
    ]);

    expect(readFileSync(comparisonFile('1-app.png')).toString('base64')).toBe(images.signedOut);

    expect(readFileSync(comparisonFile('d1-app.png')).toString('base64')).toBe(images.signedOut);

    expect(readFileSync(comparisonFile('7-app.png')).toString('base64')).toBe(images.unavailable);
});

it('writes the commit, paired images, and controls in frame order', () => {
    const entries = [signedOut, desktop, phone];
    writeFrames(entries);
    const result = compare();
    expect(result.status).toBe(0);

    const head = git('rev-parse', 'HEAD');
    expect(readFileSync(comparisonFile('commit'), 'utf8')).toBe(head);

    expect(result.output).toContain(`${comparison}/index.html`);

    const html = readFileSync(comparisonFile('index.html'), 'utf8');
    const title = html.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i)?.[1];
    expect(title).toContain(id);

    expect(title).toContain(head.trim());

    const sections = html.match(/<section\b[^>]*>[\s\S]*?<\/section>/gi) ?? [];
    expect(sections).toHaveLength(entries.length);

    entries.forEach(({ frame, viewport, env }, index) => {
        expect(existsSync(comparisonFile(`${frame}-app.png`))).toBe(true);

        expect(readFileSync(comparisonFile(`${frame}-mockup.png`)).toString('base64')).toBe(
            images.mockup,
        );

        const section = sections[index];
        const heading = section.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i)?.[1];
        expect(heading?.replace(/<[^>]*>/g, ' ')).toMatch(new RegExp(`\\b${frame}\\b`));

        expect(heading).toContain(viewport);

        for (const [name, value] of Object.entries(env ?? {})) {
            expect(heading).toContain(name);

            expect(heading).toContain(value);
        }

        expect(section).toContain(`${frame}-app.png`);

        expect(section).toContain(`${frame}-mockup.png`);

        // A snap browser may be given index.html alone, so the page can't load files beside it.
        const sources = [...section.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/gi)].map((m) => m[1]);
        expect(sources).toEqual(
            ['app', 'mockup'].map((side) => {
                const image = readFileSync(comparisonFile(`${frame}-${side}.png`));
                return `data:image/png;base64,${image.toString('base64')}`;
            }),
        );

        expect(section).toMatch(/\boverlay\b/i);

        expect(section).toMatch(
            /<button\b|<input\b[^>]*\btype\s*=\s*['"]?checkbox\b|\brole\s*=\s*['"]?(?:button|switch)\b/i,
        );

        const range = section.match(/<input\b[^>]*\btype\s*=\s*(['"]?)range\1(?=[\s/>])[^>]*>/i);
        expect(range).not.toBeNull();

        // A range input defaults to limits of 0 and 100 when those attributes are omitted.
        expect(range[0].match(/\bmin\s*=\s*['"]?([^'"\s/>]+)/i)?.[1] ?? '0').toBe('0');

        expect(range[0].match(/\bmax\s*=\s*['"]?([^'"\s/>]+)/i)?.[1] ?? '100').toBe('100');
    });
});

it('shows a mockup-only frame on its own, without starting the API or exporting the app', () => {
    writeFrames([{ frame: '59', mockup: 'character-sheet' }]);
    const result = compare();
    expect(result.status).toBe(0);

    expect(result.calls).toEqual(['mockup\tcharacter-sheet 59']);

    expect(existsSync(comparisonFile('commit'))).toBe(true);

    expect(existsSync(comparisonFile('59-app.png'))).toBe(false);

    const html = readFileSync(comparisonFile('index.html'), 'utf8');
    expect(html).toContain('<h2>Frame 59</h2>');

    const sources = [...html.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/gi)].map((m) => m[1]);
    expect(sources).toEqual([`data:image/png;base64,${images.mockup}`]);

    // There is nothing to overlay the mockup on.
    expect(html).not.toContain('<input');
});

it('exports the app only for the frames with a route', () => {
    writeFrames([{ frame: '59', mockup: 'character-sheet' }, phone]);
    const result = compare();
    expect(result.status).toBe(0);

    expect(result.calls.filter((call) => call.startsWith('app\t'))).toHaveLength(1);

    expect(existsSync(comparisonFile('59-app.png'))).toBe(false);

    expect(existsSync(comparisonFile('1-app.png'))).toBe(true);
});

it('replaces the previous comparison directory on a second run', () => {
    writeFrames([phone, desktop]);
    expect(compare().status).toBe(0);

    expect(existsSync(comparisonFile('d1-app.png'))).toBe(true);

    writeFrames([phone]);
    expect(compare().status).toBe(0);

    expect(existsSync(comparisonFile('d1-app.png'))).toBe(false);

    expect(existsSync(comparisonFile('d1-mockup.png'))).toBe(false);
});

it('names a missing app screenshot and still stops the server', async () => {
    writeFrames([phone]);
    const result = compare({ OMIT_VIEWPORT: phone.viewport });
    expect(result.status).not.toBe(0);

    expect(result.output).toContain('characters-390x812.png');

    await expectServerStopped(result.pidFile);
});

it('fails when the API never answers, stops Rails and leaves Postgres running', async () => {
    writeFrames([phone]);
    const result = compare({ API_DOWN: '1' });
    expect(result.status).not.toBe(0);

    expect(result.calls).toContainEqual(
        expect.stringMatching(/^curl\t.*http:\/\/127\.0\.0\.1:3933\/up/),
    );

    expect(result.calls.some((call) => call.startsWith('app\t'))).toBe(false);

    expect(result.calls).not.toContain('docker\tcompose stop postgres');

    await expectServerStopped(result.pidFile);
}, 75000);

it('pairs the milestone phone frames with seeded sheets, including compact and request states', () => {
    const frames = JSON.parse(readFileSync(path.join(repository, sheet, 'frames.json')))['1.9'];
    const routes = {
        1: '/characters/4',
        2: '/characters/4',
        3: '/characters/4?tab=spells',
        6: '/characters/3',
        7: '/characters/2',
        8: '/characters/2?tab=spells',
        10: '/characters/2?tab=stats',
        14: '/characters/4?tab=gear',
        15: '/characters/4?tab=character',
        44: '/characters/1',
        59: '/characters/4',
        60: '/characters/4',
        61: '/characters/0',
        62: '/characters/6',
    };
    const states = {
        2: 'compact',
        3: 'compact',
        8: 'compact',
        14: 'compact',
        15: 'compact',
        59: 'loading',
        60: 'failed',
    };
    expect(frames).toEqual(
        Object.entries(routes).map(([frame, route]) => ({
            frame,
            route,
            mockup: 'character-sheet',
            data: 'seeded',
            viewport: '390x812',
            state: states[frame],
            mockupScroll: frame === '6' ? 690 : undefined,
            shows: expect.any(String),
        })),
    );
});

it('runs the browser smoke test and uses distinct captures for seeded sheets on the same route', () => {
    const play = { ...phone, mockup: 'character-sheet', route: '/characters/4' };
    writeFrames([play, { ...play, frame: '2', state: 'compact' }], '1.9');
    stub(
        'stubs/node',
        `[[ "$1" == scripts/compare-sheets.js ]]
[[ "$EXPO_PUBLIC_API_URL" == '${apiUrl}' && "$EXPO_PUBLIC_API_TOKEN" == '${apiToken}' ]]
[[ "$EXPO_PUBLIC_FIXTURES" == false ]]
cp "$FIXTURE_ROOT/images/seeded.png" "$2/1-app.png"
cp "$FIXTURE_ROOT/images/signedOut.png" "$2/2-app.png"`,
    );
    const result = compare({ EXPO_PUBLIC_FIXTURES: 'true' }, '1.9');
    expect(result.status).toBe(0);

    expect(readFileSync(path.join(fixture.root, sheet, 'comparison/1.9/2-app.png'), 'base64')).toBe(
        images.signedOut,
    );
});

it('scrolls just the variants mockup to the two-class plate', () => {
    const mockup = 'character-sheet';
    writeFrames([
        { frame: '1', mockup },
        { frame: '6', mockup, mockupScroll: 690 },
    ]);
    const result = compare();
    expect(result.calls).toContain('scroll=690 character-sheet 6');
});
