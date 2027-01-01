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
 * @param options - Page fields that override the fixture defaults, and `apiOrigin` for an API that
 *   isn't on the fixture's own server.
 */
async function check(body, { apiOrigin, ...options } = {}) {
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
        apiOrigin,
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

it('measures a control cut off by its box from the middle of what shows', async () => {
    const cutOff = (shown) => `
        <div style="overflow: hidden; height: ${shown}px">
            <textarea aria-label="Notes" style="height: 400px"></textarea>
        </div>
        <p>What follows</p>`;

    expect(await check(cutOff(100))).toEqual([]);

    expect((await check(cutOff(30))).map(({ rule, detail }) => [rule, detail])).toEqual([
        ['hit-area', 'answers across 44 by 30'],
    ]);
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

it('finds violations at the end of columns that scroll on their own', async () => {
    const column = (height, name) => `
        <div style="flex: 1; overflow-y: auto">
            <div style="height: ${height}px"></div>
            <button aria-label="${name}" style="width: 40px; height: 40px"></button>
        </div>`;
    const violations = await check(`
        <div style="display: flex; height: calc(100vh - 100px)">
            ${column(1200, 'Short')}${column(3000, 'Long')}
        </div>
    `);

    // One that's still out of view is reported too, but as 0 by 0.
    expect(violations.map(({ name, detail }) => [name, detail])).toEqual([
        ['Short', 'answers across 40 by 40'],
        ['Long', 'answers across 40 by 40'],
    ]);
});

describe('typing', () => {
    it('types into a text area, in a window that starts as tall as the page asks', async () => {
        const violations = await check(
            `<textarea aria-label="Notes" style="height: 44px"></textarea><p id="typed"></p>
            <script>
                document.querySelector('textarea').addEventListener('input', ({ target }) => {
                    document.getElementById('typed').textContent = target.value + innerHeight;
                });
            </script>`,
            { height: 1500, type: { into: 'Notes', text: 'Tall ', shows: 'Tall 1500' } },
        );

        expect(violations).toEqual([]);
    });

    it('answers a save sent as JSON to an API on another origin', async () => {
        const violations = await check(
            `<p id="answer"></p>
            <script>
                fetch('http://127.0.0.1:39999/api/v1/notes', {
                    method: 'PATCH',
                    headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
                    body: '{}',
                })
                    .then((response) => response.json())
                    .then(({ notes }) => (document.getElementById('answer').textContent = notes));
            </script>`,
            {
                apiOrigin: 'http://127.0.0.1:39999',
                click: { selector: 'h1', shows: 'Kept' },
                reply: () => ({ status: 200, body: { notes: 'Kept' } }),
            },
        );

        expect(violations).toEqual([]);
    });
});

describe('fits', () => {
    // The page's padding leaves 374 for the button, or 359 beside a scrollbar.
    const wideRow = `
        <div role="button" style="display: flex; height: 44px">
            <span style="flex: none; width: 365px">Investigation +20</span>
        </div>`;
    const tall = '<div style="height: 2000px"></div>';

    it('reports content outside its control only while a scrollbar narrows the page', async () => {
        const beside = await check(wideRow + tall, { fits: true });

        expect(beside).toEqual([
            {
                page,
                width,
                rule: 'outside',
                name: 'Investigation +20',
                detail: '"Investigation +20" is 6.0 outside it',
            },
        ]);

        expect(await check(wideRow, { fits: true })).toEqual([]);
    });

    it('leaves pages that do not ask for it alone', async () => {
        expect(await check(wideRow + tall)).toEqual([]);
    });

    it('reports a page and a column whose content is wider than they are', async () => {
        const violations = await check(
            `<div style="overflow: hidden auto; width: 200px; height: 100px">
                <div style="width: 230px; height: 90px">Skills</div>
            </div>
            <div style="width: 500px">Gear</div>`,
            { fits: true },
        );

        expect(violations.map(({ rule, name, detail }) => [rule, name, detail])).toEqual([
            ['sideways-scroll', 'page', 'content is 118 wider than its 390'],
            ['sideways-scroll', 'Skills', 'content is 30 wider than its 200'],
        ]);
    });

    it('allows hit areas and corner badges, and checks again at each width', async () => {
        const violations = await check(
            `<button>Save<span class="hit-area" aria-hidden="true"></span></button>
            <div role="button" style="display: flex; height: 44px; margin-top: 20px">
                <span style="flex: none; width: 345px">Medicine</span>
            </div>`,
            { fits: true, widths: [390, 360], reuseAcrossWidths: true },
        );

        expect(violations.map(({ rule, name, width: at }) => [rule, name, at])).toEqual([
            ['outside', 'Medicine', 360],
        ]);
    });
});

describe('pinned', () => {
    // Under 480 tall the header has a different button, as the sheet's wide plate has another row.
    const styles = `
        <style>
            #header { position: fixed; inset: 0 0 auto; height: 100px; }
            #header > button { position: absolute; top: 20px; left: 0; }
            #row { display: none; }
            @media (max-height: 479px) {
                #tall { display: none; }
                #row { display: block; }
            }
        </style>`;
    const header = (contents) => `<div id="header">${contents}</div>`;
    const tallBody = '<div style="height: 2000px"></div>';
    const pinned = { height: 390, selector: '#header', waitFor: '#row' };

    it('keeps a layout that growing the window would replace', async () => {
        const body =
            styles +
            header(
                '<button id="tall">Tall</button><button id="row" style="width: 40px">Short</button>',
            ) +
            tallBody;
        const violations = await check(body, { pinned });

        expect(violations).toEqual([
            {
                page,
                width,
                rule: 'hit-area',
                name: 'Short',
                detail: 'answers across 40 by 44',
            },
        ]);

        expect(await check(body)).toEqual([]);
    });

    it("reports a hit area cut off by the window's edge", async () => {
        const button = (top) =>
            `<button id="row" style="top: ${top}px; height: 24px">Condition
                <span class="hit-area" style="inset: -10px 0" aria-hidden="true"></span></button>`;
        const violations = await check(styles + header(button(6)) + tallBody, { pinned });

        expect(violations.map(({ rule, name, detail }) => [rule, name, detail])).toEqual([
            ['hit-area', 'Condition', 'answers across 44 by 40'],
        ]);

        expect(await check(styles + header(button(10)) + tallBody, { pinned })).toEqual([]);
    });

    it('checks axe rules, hit areas and overlaps only inside the selector', async () => {
        const broken = (name) => `
            <button aria-label="${name}" style="left: 60px">Other</button>
            <button style="left: 120px; width: 40px">${name} small</button>
            <button style="left: 180px">${name} left</button>
            <button style="left: 200px">${name} right</button>`;
        const violations = await check(
            // The second set is outside the header, first in view and then scrolled out of it.
            styles +
                header('<button id="row">Back</button>' + broken('Header')) +
                broken('Body') +
                tallBody +
                broken('End'),
            { pinned },
        );

        expect(violations.map(({ rule, name }) => [rule, name])).toEqual([
            ['label-content-name-mismatch', 'Header'],
            ['target-size', 'Header left'],
            ['hit-area', 'Header small'],
            ['hit-area', 'Header left'],
            ['overlap', 'Header left'],
        ]);
    });

    it('keeps its height at every width of a reused page', async () => {
        const violations = await check(
            styles +
                header('<button id="tall">Tall</button><button id="row">Short</button>') +
                `<style>@media (min-width: 800px) { #row { width: 40px !important; } }</style>` +
                tallBody,
            { pinned, widths: [720, 844], reuseAcrossWidths: true },
        );

        expect(violations.map(({ name, width: at }) => [name, at])).toEqual([['Short', 844]]);
    });

    it.each([
        ['is hidden', '<div style="display: none"><button id="row">Save</button></div>'],
        ['is transparent', '<div style="opacity: 0"><button id="row">Save</button></div>'],
        ['is outside the element', '</div><button id="row">Save</button><div>'],
    ])('refuses a page whose short layout %s', async (_case, contents) => {
        await expect(check(styles + header(contents), { pinned })).rejects.toThrow(
            '"#row" never appeared in "#header"',
        );
    });

    it('checks what fits only inside the selector', async () => {
        const wide = (name, id = '') => `
            <button ${id} style="display: flex; width: 60px">
                <span style="flex: none; width: 70px">${name}</span></button>
            <div style="overflow: hidden auto; width: 100px; height: 50px; margin-top: 60px">
                <div style="width: 130px; height: 40px">${name} column</div></div>`;
        const violations = await check(
            styles + header(wide('Header', 'id="row"')) + tallBody + wide('Body'),
            { pinned, fits: true },
        );

        expect(violations.map(({ rule, name }) => [rule, name])).toEqual([
            ['sideways-scroll', 'Header column'],
            ['outside', 'Header'],
        ]);
    });

    it('reports a pinned element whose own content is wider than it', async () => {
        const violations = await check(
            styles + header('<button id="row" style="width: 450px">Long name</button>'),
            { pinned, fits: true },
        );

        expect(violations.map(({ rule, detail }) => [rule, detail])).toContainEqual([
            'sideways-scroll',
            'content is 60 wider than its 390',
        ]);
    });
});

it("opens a page at its own widths instead of the run's", async () => {
    const violations = await check('<button style="width: 40px">Save</button>', {
        widths: [720, 1280],
    });

    expect(violations.map((violation) => violation.width)).toEqual([720, 1280]);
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

    expect(reply).toHaveBeenCalledWith(new URL('/api/characters?sort=name', origin), 'GET');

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

    expect(reply).toHaveBeenCalledWith(new URL('/api/characters', origin), 'GET');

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

it("presses a key on a control that a script's click doesn't change", async () => {
    const violations = await check(
        `<div role="spinbutton" tabindex="0" aria-label="Slots" id="slots">2</div>
        <div id="result"></div>
        <script>
            document.getElementById('slots').addEventListener('keydown', ({ key, isTrusted }) => {
                if (key !== 'ArrowDown' || !isTrusted) return;
                document.getElementById('result').innerHTML =
                    '<button style="width: 40px; height: 40px">Spent</button>';
            });
        </script>`,
        { click: { selector: '#slots', key: 'ArrowDown', shows: 'Spent' } },
    );

    expect(violations).toContainEqual(
        expect.objectContaining({ page, width, rule: 'hit-area', name: 'Spent' }),
    );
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

it('makes several clicks in order, waiting for each result', async () => {
    const violations = await check(
        `<button id="open" style="width: 44px; height: 44px">Open</button>
        <div id="result"></div>
        <script>
            const result = document.getElementById('result');
            document.getElementById('open').addEventListener('click', () => {
                setTimeout(() => {
                    result.innerHTML = '<button id="save">Save</button>';
                    document.getElementById('save').addEventListener('click', () => {
                        result.innerHTML = '<p>Saved</p><button></button>';
                    });
                }, 100);
            });
        </script>`,
        {
            click: [
                { selector: '#open', waitFor: '#save' },
                { selector: '#save', shows: 'Saved' },
            ],
        },
    );

    expect(violations).toContainEqual(
        expect.objectContaining({ page, width, rule: 'button-name' }),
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

it('retries a text probe interrupted by navigation without hiding other browser errors', async () => {
    const { waitForText } = require('./check-pages');
    const evaluate = jest
        .fn()
        .mockRejectedValueOnce(new Error('Runtime.evaluate: Inspected target navigated or closed'))
        .mockResolvedValueOnce(true)
        .mockRejectedValueOnce(new Error('Chromium closed'));
    await waitForText({ evaluate }, 'SecondaryButton');

    expect(evaluate).toHaveBeenCalledTimes(2);

    await expect(waitForText({ evaluate }, 'SecondaryButton')).rejects.toThrow('Chromium closed');
});

it('keeps 0.25-point precision at the 44-point threshold', async () => {
    const violations = await check(`
        <button style="width: 43.25px; height: 44px">Too narrow</button>
        <button style="width: 43.5px; height: 44px">Just enough</button>
    `);

    expect(violations).toEqual([
        {
            page,
            width,
            rule: 'hit-area',
            name: 'Too narrow',
            detail: 'answers across 43 by 44',
        },
    ]);
});

it('catches 1px interior obstructions regardless of clipping or pseudo-elements', async () => {
    const violations = await check(`
        <style>
            .pseudo-overlay { position: absolute; inset: 0; pointer-events: none; }
            .pseudo-overlay::before {
                content: '';
                position: absolute;
                top: 0;
                bottom: 0;
                left: 39px;
                width: 1px;
                pointer-events: auto;
            }
        </style>
        <div style="position: relative; width: 60px; height: 44px">
            <button style="width: 60px; height: 44px">Plain overlay</button>
            <div style="position: absolute; top: 0; bottom: 0; left: 39px; width: 1px"></div>
        </div>
        <div style="position: relative; width: 60px; height: 44px">
            <button style="width: 60px; height: 44px">Clipped</button>
            <div style="position: absolute; inset: 0; clip-path: inset(0 20px 0 39px)"></div>
        </div>
        <div style="position: relative; width: 60px; height: 44px">
            <button style="width: 60px; height: 44px">Overflow border</button>
            <div style="position: absolute; inset: 0; overflow: hidden; pointer-events: none; border: solid transparent; border-width: 0 20px 0 39px">
                <div style="position: absolute; inset: 0 -20px 0 -39px; pointer-events: auto"></div>
            </div>
        </div>
        <div style="position: relative; width: 60px; height: 44px">
            <button style="width: 60px; height: 44px">Pseudo overlay</button>
            <div class="pseudo-overlay"></div>
        </div>
    `);

    expect(violations).toEqual([
        {
            page,
            width,
            rule: 'hit-area',
            name: 'Plain overlay',
            detail: 'answers across 39 by 44',
        },
        {
            page,
            width,
            rule: 'hit-area',
            name: 'Clipped',
            detail: 'answers across 39 by 44',
        },
        {
            page,
            width,
            rule: 'hit-area',
            name: 'Overflow border',
            detail: 'answers across 38 by 44',
        },
        {
            page,
            width,
            rule: 'hit-area',
            name: 'Pseudo overlay',
            detail: 'answers across 38 by 44',
        },
    ]);
});

it('reloads per width by default so starting-width state cannot hide violations', async () => {
    const { checkPages } = require('./check-pages');
    let loads = 0;
    const initWidthServer = createServer((request, response) => {
        if (request.url === '/init-width') {
            loads += 1;
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
                .end(`<!doctype html>
                <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>Init width</title>
                    <style>button { box-sizing: border-box; border: 0; width: 44px; height: 44px; }</style>
                </head>
                <body>
                    <main><h1>Init width</h1><button id="target">Go</button></main>
                    <script>
                        if (window.innerWidth > 1000) {
                            document.getElementById('target').style.width = '36px';
                        }
                    </script>
                </body>
                </html>`);
        } else {
            response.writeHead(404).end();
        }
    });
    initWidthServer.listen(0, '127.0.0.1');
    await once(initWidthServer, 'listening');
    const initWidthOrigin = `http://127.0.0.1:${initWidthServer.address().port}`;

    try {
        const violations = await checkPages({
            origin: initWidthOrigin,
            pages: [{ name: 'init-width', route: '/init-width', shows: 'Init width' }],
            widths: [390, 1440],
        });

        expect(loads).toBe(2);

        expect(violations).toEqual([
            {
                page: 'init-width',
                width: 1440,
                rule: 'hit-area',
                name: 'Go',
                detail: 'answers across 36 by 44',
            },
        ]);
    } finally {
        const closed = once(initWidthServer, 'close');
        initWidthServer.close();
        initWidthServer.closeAllConnections();
        await closed;
    }
});

it('reuses one load across widths when opted in and still catches responsive violations', async () => {
    const { checkPages } = require('./check-pages');
    let loads = 0;
    const responsiveServer = createServer((request, response) => {
        if (request.url === '/responsive') {
            loads += 1;
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
                .end(`<!doctype html>
                <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>Responsive</title>
                    <style>
                        button { box-sizing: border-box; border: 0; width: 44px; height: 44px; }
                        @media (min-width: 1000px) { button { width: 38px; } }
                    </style>
                </head>
                <body><main><h1>Responsive page</h1><button>Go</button></main></body>
                </html>`);
        } else {
            response.writeHead(404).end();
        }
    });
    responsiveServer.listen(0, '127.0.0.1');
    await once(responsiveServer, 'listening');
    const responsiveOrigin = `http://127.0.0.1:${responsiveServer.address().port}`;

    try {
        const violations = await checkPages({
            origin: responsiveOrigin,
            pages: [
                {
                    name: 'responsive',
                    route: '/responsive',
                    shows: 'Responsive page',
                    reuseAcrossWidths: true,
                },
            ],
            widths: [390, 1440],
        });

        expect(loads).toBe(1);

        expect(violations).toEqual([
            {
                page: 'responsive',
                width: 1440,
                rule: 'hit-area',
                name: 'Go',
                detail: 'answers across 38 by 44',
            },
        ]);
    } finally {
        const closed = once(responsiveServer, 'close');
        responsiveServer.close();
        responsiveServer.closeAllConnections();
        await closed;
    }
});

it('reloads per width for interactive pages even when reuseAcrossWidths is set', async () => {
    const { checkPages } = require('./check-pages');
    let loads = 0;
    const interactiveServer = createServer((request, response) => {
        if (request.url === '/interactive') {
            loads += 1;
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
                .end(`<!doctype html>
                <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>Interactive</title>
                    <style>button { box-sizing: border-box; border: 0; width: 44px; height: 44px; }</style>
                </head>
                <body>
                    <main>
                        <h1>Interactive</h1>
                        <button id="toggle" aria-expanded="false">More</button>
                    </main>
                    <script>
                        document.getElementById('toggle').addEventListener('click', (event) => {
                            event.currentTarget.setAttribute('aria-expanded', 'true');
                        });
                    </script>
                </body>
                </html>`);
        } else {
            response.writeHead(404).end();
        }
    });
    interactiveServer.listen(0, '127.0.0.1');
    await once(interactiveServer, 'listening');
    const interactiveOrigin = `http://127.0.0.1:${interactiveServer.address().port}`;

    try {
        const violations = await checkPages({
            origin: interactiveOrigin,
            pages: [
                {
                    name: 'interactive',
                    route: '/interactive',
                    shows: 'Interactive',
                    reuseAcrossWidths: true,
                    click: {
                        selector: '#toggle[aria-expanded="false"]',
                        waitFor: '#toggle[aria-expanded="true"]',
                    },
                },
            ],
            widths: [390, 1440],
        });

        expect(loads).toBe(2);

        expect(violations).toEqual([]);
    } finally {
        const closed = once(interactiveServer, 'close');
        interactiveServer.close();
        interactiveServer.closeAllConnections();
        await closed;
    }
});

it('rejects and cleans up Chromium when an API reply throws alongside another worker', async () => {
    const { checkPages } = require('./check-pages');
    const directory = mkdtempSync(path.join(tmpdir(), 'a11y-throw-test-'));
    const profileFile = path.join(directory, 'profile');
    const originalPath = env.PATH;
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
    env.PATH = `${directory}${path.delimiter}${originalPath}`;

    const throwServer = createServer((request, response) => {
        if (request.url === '/boom') {
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
                .end(`<!doctype html>
                <html lang="en"><body><main><h1>Boom</h1></main>
                <script>fetch('/api/boom');</script></body></html>`);
        } else if (request.url === '/slow') {
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
                .end(`<!doctype html>
                <html lang="en"><body><main><h1>Slow</h1></main>
                <script>fetch('/api/slow');</script></body></html>`);
        } else {
            response.writeHead(404).end();
        }
    });
    throwServer.listen(0, '127.0.0.1');
    await once(throwServer, 'listening');
    const throwOrigin = `http://127.0.0.1:${throwServer.address().port}`;

    try {
        const result = checkPages({
            origin: throwOrigin,
            pages: [
                {
                    name: 'throwing fixture',
                    route: '/boom',
                    shows: 'Never shown',
                    reply: () => {
                        throw new Error('fixture failed');
                    },
                },
                {
                    name: 'other worker',
                    route: '/slow',
                    shows: 'Never shown either',
                    reply: () => null,
                },
            ],
            widths: [width],
            concurrency: 2,
        });

        await expect(result).rejects.toThrow('throwing fixture at 390: fixture failed');

        const profile = readFileSync(profileFile, 'utf8').trim();
        expect(existsSync(profile)).toBe(false);

        const processes = execFileSync('ps', ['-ww', '-eo', 'args='], { encoding: 'utf8' });
        expect(processes).not.toContain(`--user-data-dir=${profile}`);
    } finally {
        env.PATH = originalPath;
        const closed = once(throwServer, 'close');
        throwServer.close();
        throwServer.closeAllConnections();
        await closed;
        rmSync(directory, { recursive: true, force: true });
    }
});

it('runs pages in parallel without Fetch or input cross-talk and keeps deterministic order', async () => {
    const { checkPages } = require('./check-pages');
    const crossApiOrigin = 'http://127.0.0.1:39999';
    const parallelServer = createServer((request, response) => {
        const match = request.url.match(/^\/p\/([a-d])$/);
        if (!match) {
            response.writeHead(404).end();
            return;
        }
        const id = match[1];
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html>
            <html lang="en">
            <head>
                <meta charset="utf-8">
                <title>Page ${id}</title>
                <style>
                    button, input { box-sizing: border-box; border: 0; width: 44px; height: 44px; }
                </style>
            </head>
            <body>
                <main>
                    <h1>Page ${id}</h1>
                    <input aria-label="Filter ${id}" id="filter">
                    <p id="status"></p>
                    <button style="width: 36px; height: 44px">Small ${id}</button>
                </main>
                <script>
                    fetch('${crossApiOrigin}/api/item/${id}', { headers: { Authorization: 'Bearer tok' } })
                        .then((res) => res.json())
                        .then(({ label }) => {
                            document.getElementById('status').textContent = label;
                        });
                    document.getElementById('filter').addEventListener('input', (event) => {
                        document.getElementById('status').textContent = 'Typed ' + event.target.value;
                    });
                </script>
            </body>
            </html>`);
    });
    parallelServer.listen(0, '127.0.0.1');
    await once(parallelServer, 'listening');
    const parallelOrigin = `http://127.0.0.1:${parallelServer.address().port}`;

    try {
        const pages = ['a', 'b', 'c', 'd'].map((id) => ({
            name: `page-${id}`,
            route: `/p/${id}`,
            shows: `Loaded ${id}`,
            reply: (url) => ({
                status: 200,
                body: { label: url.pathname === `/api/item/${id}` ? `Loaded ${id}` : 'WRONG' },
            }),
            type: { into: `Filter ${id}`, text: `val-${id}`, shows: `Typed val-${id}` },
        }));

        const violations = await checkPages({
            origin: parallelOrigin,
            apiOrigin: crossApiOrigin,
            pages,
            widths: [390],
            concurrency: 3,
        });

        expect(violations).toEqual(
            ['a', 'b', 'c', 'd'].map((id) => ({
                page: `page-${id}`,
                width: 390,
                rule: 'hit-area',
                name: `Small ${id}`,
                detail: 'answers across 36 by 44',
            })),
        );
    } finally {
        const closed = once(parallelServer, 'close');
        parallelServer.close();
        parallelServer.closeAllConnections();
        await closed;
    }
});
