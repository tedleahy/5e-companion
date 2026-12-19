/** @jest-environment node */

// cspell:words esac
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { env } = require('node:process');

jest.setTimeout(30000);

const width = 390;
const page = 'fixture';
const route = '/fixture';
let server;
let origin;
let html;

beforeAll(async () => {
    server = createServer((request, response) => {
        if (request.url === route) {
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
        } else {
            response.writeHead(404).end();
        }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
});

/**
 * Runs the real checker on one small page served at a route other than the origin root.
 *
 * @param body - HTML placed after the fixture's heading.
 * @param options - Page fields that override the fixture defaults.
 */
async function check(body, options = {}) {
    // Load inside each case so every test reports its failure before the checker exists.
    const { checkPages } = require('./check-pages');
    html = `<!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <title>Accessibility fixture</title>
            <style>
                button, input { box-sizing: border-box; width: 44px; height: 44px; }
                button { border: 0; position: relative; }
                .hit-area { position: absolute; inset: -4px 0; opacity: 0; }
            </style>
        </head>
        <body><main><h1>Fixture page</h1>${body}</main></body>
        </html>`;
    return checkPages({
        origin,
        pages: [{ name: page, route, shows: 'Fixture page', ...options }],
        widths: [width],
    });
}

it('passes a 44-point button and a 36-point button with an invisible hit area', async () => {
    const violations = await check(`
        <button>Save</button>
        <button style="height: 36px">Open<span class="hit-area" aria-hidden="true"></span></button>
    `);

    expect(violations).toEqual([]);
});

it('reports the page, width and axe rule for a button with no name', async () => {
    const violations = await check('<button></button>');

    expect(violations).toContainEqual(
        expect.objectContaining({ page, width, rule: 'button-name' }),
    );
});

it('reports the size of a 40-point button', async () => {
    const violations = await check('<button style="width: 40px; height: 40px">Save</button>');

    expect(violations).toContainEqual({
        page,
        width,
        rule: 'hit-area',
        name: 'Save',
        detail: 'answers across 40 by 40',
    });
});

it('reports a full-size button whose side is covered by another element', async () => {
    const violations = await check(`
        <div style="position: relative; width: 44px">
            <button>Save</button>
            <div style="position: absolute; inset: 0 0 0 auto; width: 12px"></div>
        </div>
    `);

    expect(violations).toContainEqual(
        expect.objectContaining({ page, width, rule: 'hit-area', name: 'Save' }),
    );
});

it('names both buttons when their invisible hit areas overlap', async () => {
    const violations = await check(`
        <div style="display: flex; flex-direction: column; align-items: start; gap: 4px">
            <button>Up<span class="hit-area" aria-hidden="true"></span></button>
            <button>Down<span class="hit-area" aria-hidden="true"></span></button>
        </div>
    `);
    const overlaps = violations.filter(({ rule }) => rule === 'overlap');

    expect(overlaps).toEqual([expect.objectContaining({ page, width })]);

    const [{ name, detail }] = overlaps;
    expect(['Up', 'Down']).toContain(name);

    expect(detail).toContain(name === 'Up' ? 'Down' : 'Up');
});

it('skips disabled controls, built the way React Native Web builds them or native', async () => {
    const violations = await check(`
        <div role="button" aria-disabled="true"
            style="width: 120px; height: 44px; pointer-events: none">
            <span style="pointer-events: auto">Edit</span>
        </div>
        <button disabled style="width: 40px; height: 40px">Save</button>
    `);

    expect(violations).toEqual([]);
});

it('leaves a box that ignores pointer events out of the overlap check', async () => {
    const violations = await check(`
        <div style="position: relative; height: 44px">
            <button style="position: absolute; left: 0; width: 60px; pointer-events: none">
                <span style="position: absolute; inset: 0 16px 0 0; pointer-events: auto">Up</span>
            </button>
            <button style="position: absolute; left: 52px">Down</button>
        </div>
    `);

    expect(violations).toEqual([]);
});

it('allows a clear button wholly within the input area and touching its edges', async () => {
    const violations = await check(`
        <div style="position: relative; width: 240px; height: 44px">
            <input aria-label="Search" style="display: block; width: 100%">
            <button aria-label="Clear" style="position: absolute; top: 0; right: 0">Clear</button>
        </div>
    `);

    expect(violations).toEqual([]);
});

it('finds axe and hit-area violations below the fold of an inner scroller', async () => {
    const violations = await check(`
        <div style="height: calc(100vh - 100px); overflow-y: auto">
            <div style="height: 1200px"></div>
            <button aria-label="Open another dialog">Save</button>
            <button style="width: 40px; height: 40px">Save</button>
        </div>
    `);

    expect(violations).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                page,
                width,
                rule: 'label-content-name-mismatch',
                name: 'Open another dialog',
            }),
            expect.objectContaining({ page, width, rule: 'hit-area', name: 'Save' }),
        ]),
    );
});

it('answers an API request with the reply status and body before checking the page', async () => {
    const reply = jest.fn(() => ({ status: 401, body: { message: 'Sign in to continue' } }));
    const violations = await check(
        `<p id="status"></p>
        <script>
            fetch('/api/characters?sort=name').then(async (response) => {
                if (response.status === 401) {
                    document.getElementById('status').textContent = (await response.json()).message;
                }
            });
        </script>`,
        { shows: 'Sign in to continue', reply },
    );

    expect(reply).toHaveBeenCalledWith(new URL('/api/characters?sort=name', origin));

    expect(violations).toEqual([]);
});

it('leaves the API request pending when the reply is null', async () => {
    const reply = jest.fn(() => null);
    const violations = await check(
        `<p id="status"></p>
        <script>
            const status = document.getElementById('status');
            fetch('/api/characters').then(
                () => { status.textContent = 'Request finished'; },
                () => { status.textContent = 'Request failed'; },
            );
            setTimeout(() => {
                if (!status.textContent) status.textContent = 'Still loading';
            }, 250);
        </script>`,
        { shows: 'Still loading', reply },
    );

    expect(reply).toHaveBeenCalledWith(new URL('/api/characters', origin));

    expect(violations).toEqual([]);
});

it('types into the named input and checks the content it reveals', async () => {
    const violations = await check(
        `<input aria-label="Other field">
        <input aria-label="Find a character" id="search">
        <p id="result"></p>
        <script>
            document.getElementById('search').addEventListener('input', (event) => {
                if (event.target.value === 'Vesper') {
                    document.getElementById('result').innerHTML =
                        '<button style="width: 40px; height: 40px">Search complete</button>';
                }
            });
        </script>`,
        { type: { into: 'Find a character', text: 'Vesper', shows: 'Search complete' } },
    );

    expect(violations).toContainEqual(
        expect.objectContaining({ page, width, rule: 'hit-area', name: 'Search complete' }),
    );
});

it('clicks a matching control and checks the revealed state', async () => {
    const violations = await check(
        `<div role="tablist" aria-label="Sections">
            <button role="tab" aria-selected="true" id="tab-a">One</button>
            <button role="tab" aria-selected="false" id="tab-b">Two</button>
        </div>
        <div role="tabpanel" aria-label="One" id="panel"></div>
        <script>
            document.getElementById('tab-b').addEventListener('click', () => {
                document.getElementById('tab-a').setAttribute('aria-selected', 'false');
                document.getElementById('tab-b').setAttribute('aria-selected', 'true');
                const panel = document.getElementById('panel');
                panel.setAttribute('aria-label', 'Two');
                panel.innerHTML = '<button></button>';
            });
        </script>`,
        { click: { selector: '#tab-b', waitFor: '[role="tabpanel"][aria-label="Two"]' } },
    );

    expect(violations).toContainEqual(
        expect.objectContaining({ page, width, rule: 'button-name' }),
    );
});

it('captures the selected sheet tab at 2× and keeps it selected across sizes', async () => {
    const { shootTab } = require('../shoot-tab');
    html = `<!doctype html>
        <button role="tab" data-testid="sheet-tab-play" aria-selected="true">Play</button>
        <button role="tab" data-testid="sheet-tab-stats" aria-selected="false">Stats</button>
        <div role="tabpanel" aria-label="Play">Play panel</div>
        <script>
            const stats = document.querySelector('[data-testid="sheet-tab-stats"]');
            stats.onclick = () => {
                stats.setAttribute('aria-selected', 'true');
                setTimeout(() => {
                    const panel = document.querySelector('[role="tabpanel"]');
                    panel.setAttribute('aria-label', 'Stats');
                    panel.textContent = 'Stats panel';
                    document.body.style.background = 'blue';
                }, 75);
            };
        </script>`;
    const directory = mkdtempSync(path.join(tmpdir(), 'sheet-tab-shots-'));
    try {
        await shootTab(origin + route, 'play', path.join(directory, 'play'), ['200x140']);
        await shootTab(origin + route, 'stats', path.join(directory, 'stats'), [
            '200x140',
            '225x150',
        ]);

        const play = readFileSync(path.join(directory, 'play-200x140.png'));
        const stats = readFileSync(path.join(directory, 'stats-200x140.png'));
        const resized = readFileSync(path.join(directory, 'stats-225x150.png'));
        expect(stats.equals(play)).toBe(false);
        expect(stats.readUInt32BE(16)).toBe(400);
        expect(stats.readUInt32BE(20)).toBe(280);
        expect(resized.readUInt32BE(16)).toBe(450);
        expect(resized.readUInt32BE(20)).toBe(300);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

it('scrolls a container into a scrolled state without growing it back out of view', async () => {
    const violations = await check(
        `<div id="scroller" style="height: 300px; overflow-y: auto">
            <div id="header" style="position: sticky; top: 0">
                <button id="tall">Tall</button>
            </div>
            <div id="body"></div>
        </div>
        <script>
            const scroller = document.getElementById('scroller');
            scroller.addEventListener('scroll', () => {
                if (scroller.scrollTop >= 60) {
                    document.getElementById('header').innerHTML =
                        '<button id="compact" style="width: 40px; height: 40px">Back</button>';
                }
            });
        </script>`,
        {
            scroll: {
                selector: '#scroller',
                y: 120,
                fillSelector: '#body',
                fillHeight: 1200,
                waitFor: '#compact',
            },
        },
    );

    expect(violations).toContainEqual(
        expect.objectContaining({ page, width, rule: 'hit-area', name: 'Back' }),
    );
});

it('names a page and width when its expected text is missing and cleans up Chromium', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'a11y-test-'));
    const profileFile = path.join(directory, 'profile');
    const originalPath = env.PATH;
    // Record the real Chromium profile argument, without assuming the checker's directory name.
    writeFileSync(
        path.join(directory, 'chromium'),
        `#!/bin/sh
for arg do
    case "$arg" in
        --user-data-dir=*) printf '%s\\n' "\${arg#*=}" > "$(dirname "$0")/profile" ;;
    esac
done
PATH="\${PATH#*:}" exec chromium "$@"
`,
        { mode: 0o755 },
    );
    // Child processes inherit Node's environment, which Jest copies into its test global.
    env.PATH = `${directory}${path.delimiter}${originalPath}`;

    try {
        const result = check('', { name: 'missing content', shows: 'Expected page content' });

        await expect(result).rejects.toThrow('missing content');

        await expect(result).rejects.toThrow(String(width));

        const profile = readFileSync(profileFile, 'utf8').trim();
        expect(existsSync(profile)).toBe(false);

        const processes = execFileSync('ps', ['-ww', '-eo', 'args='], { encoding: 'utf8' });
        expect(processes).not.toContain(`--user-data-dir=${profile}`);
    } finally {
        env.PATH = originalPath;
        rmSync(directory, { recursive: true, force: true });
    }
});
