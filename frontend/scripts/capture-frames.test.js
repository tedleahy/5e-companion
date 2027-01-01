/** @jest-environment node */

const { once } = require('node:events');
const {
    existsSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    writeFileSync,
} = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { env } = require('node:process');

const brenna = require('../../contracts/character-sheet/brenna.json');
const { captureFrames } = require('./capture-frames');
const { writeGallery } = require('./mockup-fixture');
const { captureMockups, findFrame } = require('./mockup-frames');
const { resizeTest, smokeTest } = require('./sheet-smoke');
const { withWebBuild } = require('./web-build');

jest.mock('./web-build', () => ({ withWebBuild: jest.fn() }));
jest.mock('./sheet-smoke', () => ({
    ...jest.requireActual('./sheet-smoke'),
    smokeTest: jest.fn(),
    resizeTest: jest.fn(),
}));
// Most tests name their frames for themselves, and look only at the app.
jest.mock('./mockup-frames', () => ({
    ...jest.requireActual('./mockup-frames'),
    captureMockups: jest.fn(),
    findFrame: jest.fn(),
}));
jest.setTimeout(30000);

/**
 * Stands in for the app. Requests the character in its path, or the list at `/`, and writes the names
 * it got, along with the window it was given. Scrolling collapses its plate at the same offset as the real one,
 * and only the collapsed plate has a button for Status.
 */
const APP = (api) => `<!doctype html>
    <div data-testid="sheet-scroll" style="height: 100vh; overflow-y: auto">
        <div data-testid="sheet-plate-tall">Plate</div>
        <button hidden id="status" style="position: fixed; top: 40px">Add condition</button>
        <p id="result">Loading</p>
        <div style="height: 3000px"></div>
    </div>
    <script>
        const scroller = document.querySelector('[data-testid="sheet-scroll"]');
        scroller.addEventListener('scroll', () => {
            const compact = scroller.scrollTop > 16;
            scroller.firstElementChild.dataset.testid =
                compact ? 'sheet-plate-compact' : 'sheet-plate-tall';
            document.body.style.background = compact ? 'black' : 'white';
            document.getElementById('status').hidden = !compact;
        });
        document.getElementById('status').addEventListener('click', ({ target }) => {
            target.textContent = 'Conditions';
        });
        const write = (text) => {
            const scrollbar = scroller.offsetWidth - scroller.clientWidth;
            document.getElementById('result').textContent =
                text + ' at ' + innerWidth + 'x' + innerHeight + ', scrollbar ' + scrollbar;
        };
        const names = ({ name, characters }) => name ?? characters.map((one) => one.name).join(', ');
        const path = location.pathname === '/' ? '/characters' : location.pathname;
        fetch('${api}/api/v1' + path, { headers: { Authorization: 'Bearer token' } })
            .then(async (response) => write(response.ok ? names(await response.json()) : response.status))
            .catch(() => write('Offline'));
    </script>`;

/**
 * Stands in for a wide sheet with Spells open. Its tabs only answer a real press, as `click()` from a
 * script would pass even with something over them. Its query changes one thing:
 * - `?unselected` shows a pressed tab's text without selecting the tab.
 * - `?stuck` ignores the wheel.
 * - `?together` scrolls Play along with Stats.
 * - `?shrinks` shortens what's above Skills as Stats scrolls, which leaves Skills above the panel.
 */
const WIDE_SHEET = `<!doctype html>
    <style>
        [role="group"], [role="tabpanel"] { float: left; width: 45%; height: 300px; overflow-y: auto; }
        p { height: 900px; }
    </style>
    <button role="tab" data-testid="sheet-tab-stats" aria-controls="panel">Stats</button>
    <button role="tab" data-testid="sheet-tab-spells" aria-controls="panel" aria-selected="true">
        Spells
    </button>
    <div role="group" data-testid="sheet-column-play"><p>Pact magic</p></div>
    <div role="tabpanel" id="panel" data-testid="sheet-column-spells"><p>Cantrips</p></div>
    <script>
        const [stats, spells] = document.querySelectorAll('[role="tab"]');
        const [play, panel] = document.querySelectorAll('div');
        stats.addEventListener('click', ({ isTrusted }) => {
            if (!isTrusted) return;
            if (location.search !== '?unselected') {
                stats.setAttribute('aria-selected', 'true');
                spells.removeAttribute('aria-selected');
            }
            panel.dataset.testid = 'sheet-column-stats';
            panel.innerHTML = '<p>Saving throws</p><h2>Skills</h2><p>Acrobatics</p>';
        });
        if (location.search === '?shrinks') {
            panel.style.overflowAnchor = 'none';
            const shrink = () => { panel.firstElementChild.style.height = '700px'; };
            panel.addEventListener('scroll', shrink, { once: true });
        }
        if (location.search === '?stuck') {
            addEventListener('wheel', (event) => event.preventDefault(), { passive: false });
        }
        if (location.search === '?together') {
            panel.addEventListener('scroll', () => { play.scrollTop = panel.scrollTop; });
        }
    </script>`;

/**
 * Stands in for Brenna's notes and a die roll. The note saves as it's typed, and any save, even one
 * that's dropped, fetches the sheet again. Its buttons only answer a real press, and turn black under the mouse.
 */
const NOTES = (api) => `<!doctype html>
    <style>button:hover { background: black; }</style>
    <h1></h1>
    <p>Saving throws</p>
    <button id="roll">Roll</button>
    <button id="place" style="width: 200px; border: 0">Place</button>
    <button>Edit</button>
    <button>Edit</button>
    <button hidden>Gone</button>
    <div aria-hidden="true"><button aria-label="Rolled 1 and 1"></button></div>
    <textarea aria-label="Notes about Brenna"></textarea>
    <p role="status"></p>
    <p id="typed"></p>
    <p id="newer"></p>
    <div style="height: 3000px"></div>
    <button hidden id="keep">Keep my draft</button>
    <script>
        const url = '${api}/api/v1/characters/brenna';
        const note = document.querySelector('textarea');
        const load = async () => (await fetch(url)).json();
        const show = (selector, text) => { document.querySelector(selector).textContent = text; };
        load().then(({ name, notes }) => {
            show('h1', name);
            note.value = notes;
        });
        roll.addEventListener('click', ({ isTrusted }) => {
            const face = () => Math.floor(Math.random() * 8) + 1;
            if (isTrusted) show('#newer', 'Rolled ' + face() + ' and ' + face());
        });
        place.addEventListener('click', ({ offsetX }) => show('#place', 'At ' + Math.round(offsetX)));
        note.addEventListener('input', async ({ isTrusted }) => {
            if (!isTrusted) return;
            show('#typed', note.value.split('\\n').at(-1));
            show('[role="status"]', 'Saving');
            const response = await fetch(url + '/notes', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ notes: note.value }),
            }).catch(load);
            const body = await response.json();
            const failure = 'Not saved: ' + response.status + ' ' + body.error?.code;
            show('[role="status"]', response.ok ? 'Saved ' + body.lock_version : failure);
            const read = await load();
            show('#newer', read.lock_version + ': ' + read.notes);
            keep.hidden = response.status !== 409;
            const other = new URLSearchParams(location.search).get('then');
            if (!other) return;
            const { lock_version, name } = await (await fetch(url.replace('brenna', other))).json();
            show('#newer', lock_version + ': ' + name);
        });
    </script>`;

/** Stands in for Rest. Each press previews a rest, then reads the sheet again. */
const REST = (api) => `<!doctype html>
    <h1></h1>
    <button>Preview</button>
    <p id="preview"></p>
    <script>
        const url = '${api}/api/v1/characters/brenna';
        const load = async () => {
            const { name, lock_version, exhaustion_level, resources } = await (await fetch(url)).json();
            const dice = resources.find(({ kind }) => kind === 'hit_dice').current;
            document.querySelector('h1').textContent =
                name + ' ' + lock_version + ', exhaustion ' + exhaustion_level + ', dice ' + dice;
        };
        load();
        document.querySelector('button').addEventListener('click', async () => {
            const response = await fetch(url + '/rest/preview', { method: 'POST', body: '{}' });
            const { length, lock_version, error } = await response.json();
            document.querySelector('#preview').textContent =
                error?.code ?? length + ' rest from ' + lock_version;
            load();
        });
    </script>`;

const sheet = { viewport: '390x812', route: '/characters/4', data: 'seeded', shows: 'Seeded' };
let output;
let railsRequests;
let servers;
let api;

beforeEach(async () => {
    output = mkdtempSync(path.join(tmpdir(), 'capture-frames-'));
    railsRequests = [];
    const rails = await listen((request, response) => {
        response.setHeader('Access-Control-Allow-Origin', '*');
        response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        response.setHeader('Access-Control-Allow-Methods', 'GET, PATCH');
        if (request.method !== 'OPTIONS') railsRequests.push(`${request.method} ${request.url}`);
        response.end(JSON.stringify({ name: 'Seeded' }));
    });
    api = rails.origin;
    const app = await listen((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        if (request.url.startsWith('/wide')) response.end(WIDE_SHEET);
        else if (request.url.startsWith('/rest')) response.end(REST(api));
        else response.end(request.url.startsWith('/notes') ? NOTES(api) : APP(api));
    });
    servers = [rails.server, app.server];
    jest.spyOn(console, 'log').mockImplementation(() => {});
    withWebBuild.mockReset().mockImplementation((_options, check) => check(app.origin));
    captureMockups.mockReset();
    findFrame.mockReset();
    smokeTest.mockReset();
    resizeTest.mockReset();
});

afterEach(() => {
    jest.restoreAllMocks();
    for (const server of servers) {
        server.close();
        server.closeAllConnections();
    }
    rmSync(output, { recursive: true, force: true });
});

async function listen(handler) {
    const server = createServer(handler);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

function capture(entries) {
    return captureFrames({ entries, output, api });
}

function shot(frame) {
    return readFileSync(path.join(output, `${frame}-app.png`));
}

/** A PNG's width and height, which are four big-endian bytes each, from offset 16. */
function size(png) {
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

it('captures each entry at its own viewport, at 2x and without scrollbars', async () => {
    await capture([
        { ...sheet, frame: '1', shows: 'Seeded at 390x812, scrollbar 0' },
        {
            ...sheet,
            frame: 'd1',
            viewport: '1440x900',
            shows: 'Seeded at 1440x900, scrollbar 0',
        },
    ]);

    expect(size(shot('1'))).toEqual([780, 1624]);

    expect(size(shot('d1'))).toEqual([2880, 1800]);
});

it('gives each entry its own data and request state, and clears it for the next', async () => {
    // Each seeded entry asks for its own id, so the requests that reach Rails show which got through.
    const seeded = (frame) => ({ ...sheet, frame, route: `/characters/${frame}` });
    const fixture = { ...sheet, data: 'fixtures' };
    await capture([
        { ...seeded('1'), state: 'loading', shows: 'Loading' },
        seeded('2'),
        { ...seeded('3'), state: 'failed', shows: 'Offline' },
        seeded('4'),
        { ...seeded('5'), state: 'unauthorized', shows: '401' },
        seeded('6'),
        { ...fixture, frame: '7', route: '/characters/alarra', shows: 'Alarra Vane' },
        { ...fixture, frame: '8', route: '/characters/missing', shows: '404' },
        {
            ...fixture,
            frame: 'list',
            route: '/',
            shows: 'Thorn Grimsby, Alarra Vane, Vesper Quill, Brenna Duskhollow',
        },
        seeded('9'),
    ]);

    expect(railsRequests.map((request) => request.at(-1))).toEqual(['2', '4', '6', '9']);
});

it('collapses the plate for a compact entry alone', async () => {
    await capture([
        { ...sheet, frame: '1' },
        { ...sheet, frame: '2', state: 'compact' },
        { ...sheet, frame: '3' },
    ]);

    expect(shot('2').equals(shot('1'))).toBe(false);

    expect(shot('3').equals(shot('1'))).toBe(true);
});

const wide = { viewport: '820x600', route: '/wide', data: 'fixtures' };

it("shows an entry's tab, pressing it unless the sheet opened on it", async () => {
    await capture([
        { ...wide, frame: 't1', shows: 'Cantrips' },
        { ...wide, frame: 't2', tab: 'spells', shows: 'Cantrips' },
        { ...wide, frame: 't3', tab: 'stats', shows: 'Saving throws' },
    ]);

    expect(shot('t2').equals(shot('t1'))).toBe(true);

    expect(shot('t3').equals(shot('t1'))).toBe(false);
});

it("looks for an entry's text in its tab's section, not in Play", async () => {
    await expect(
        capture([{ ...wide, frame: 't3', tab: 'stats', shows: 'Pact magic' }]),
    ).rejects.toThrow('Frame t3: "Pact magic" never appeared in the stats tab');
});

it('waits for a pressed tab to be selected, not only for its text', async () => {
    const entry = { ...wide, frame: 't3', tab: 'stats', shows: 'Saving throws' };

    await expect(capture([{ ...entry, route: '/wide?unselected' }])).rejects.toThrow(
        'Frame t3: "Saving throws" never appeared in the stats tab',
    );
});

it('never takes the last page for the one it opened', async () => {
    // Chromium can acknowledge a navigation before it replaces the page. This one never replaces it.
    smokeTest.mockImplementation(async (tab) => {
        const { send } = tab;
        tab.send = async (method, params) =>
            method === 'Page.navigate' && params.url.endsWith('?held') ? {} : send(method, params);
    });
    const entry = { ...wide, data: 'seeded', tab: 'spells', shows: 'Cantrips' };

    await expect(
        capture([
            { ...entry, frame: 't1' },
            { ...entry, frame: 't2', route: '/wide?held' },
        ]),
    ).rejects.toThrow('Frame t2: The spells tab never appeared');
});

it('scrolls Stats alone to Skills', async () => {
    const stats = { ...wide, tab: 'stats', shows: 'Saving throws' };
    await capture([
        { ...stats, frame: 't2' },
        { ...stats, frame: 't3', state: 'skills' },
    ]);

    expect(shot('t3').equals(shot('t2'))).toBe(false);

    await expect(
        capture([{ ...stats, frame: 't4', route: '/wide?stuck', state: 'skills' }]),
    ).rejects.toThrow('Frame t4: Stats never scrolled to Skills');

    await expect(
        capture([{ ...stats, frame: 't5', route: '/wide?together', state: 'skills' }]),
    ).rejects.toThrow('Frame t5: Play must stay at the top');

    await expect(
        capture([{ ...stats, frame: 't6', route: '/wide?shrinks', state: 'skills' }]),
    ).rejects.toThrow('Frame t6: Stats never scrolled to Skills');
});

describe('actions', () => {
    const notes = { viewport: '390x812', route: '/notes', shows: 'Brenna Duskhollow' };
    const type = (shows, text = ' More.') => ({ type: text, into: 'Notes about Brenna', shows });

    it('presses a control and types at the end of a field, with real input', async () => {
        const lastLine = brenna.notes.split('\n').at(-1);
        await capture([
            { ...notes, frame: '1' },
            {
                ...notes,
                frame: '2',
                save: 'held',
                actions: [
                    { press: 'Roll', random: [0.7, 0.6], shows: 'Rolled 6 and 5' },
                    type(`${lastLine} More.`),
                ],
            },
        ]);

        expect(shot('2').equals(shot('1'))).toBe(false);
    });

    it('presses the given share of the way along a control', async () => {
        const actions = [{ press: 'Place', at: 0.25, shows: 'At 50' }];
        await capture([{ ...notes, frame: '65', actions }]);

        expect(shot('65')).toBeDefined();
    });

    it.each([
        ['failed', undefined, 'Not saved: 500 server_error'],
        ['saved', { notes: 'Kept.' }, 'Saved 1'],
        ['saved', { notes: 'Kept.' }, '1: Kept.'],
        ['stale', { notes: 'From the tablet.' }, 'Not saved: 409 stale_version'],
        ['stale', { notes: 'From the tablet.' }, '1: From the tablet.'],
    ])('answers a save as %s, with %j, so the page shows "%s"', async (save, changes, shows) => {
        await capture([{ ...notes, frame: '63', save, sheet: changes, actions: [type(shows)] }]);

        expect(railsRequests).toEqual([]);
    });

    it('holds a save until its page has gone, and never sends it to Rails', async () => {
        const seen = [];
        smokeTest.mockImplementation(async (tab) => {
            const { send } = tab;
            tab.send = async (method, params) => {
                if (method === 'Page.captureScreenshot') {
                    seen.push(
                        await tab.evaluate(
                            `document.querySelector('[role="status"]')?.textContent`,
                        ),
                    );
                }
                return send(method, params);
            };
        });
        const roll = { press: 'Roll', random: [0, 0], shows: 'Rolled 1 and 1' };
        await capture([
            { ...notes, frame: '1', save: 'held', actions: [type('Saving'), roll] },
            { ...sheet, frame: '2' },
        ]);

        expect(seen).toEqual(['Saving', undefined]);

        expect(railsRequests).toEqual(['GET /api/v1/characters/4']);
    });

    it("leaves other characters' sheets alone after a save", async () => {
        await capture([
            {
                ...notes,
                frame: '1',
                route: '/notes?then=alarra',
                save: 'saved',
                sheet: { notes: 'Kept.' },
                actions: [type('0: Alarra Vane')],
            },
        ]);
    });

    it("acts once the page is in its entry's state", async () => {
        const action = { press: 'Add condition', shows: 'Conditions' };
        const app = { ...sheet, data: 'fixtures', route: '/characters/brenna', shows: 'Brenna' };
        await capture([{ ...app, frame: '1', state: 'compact', actions: [action] }]);

        await expect(capture([{ ...app, frame: '2', actions: [action] }])).rejects.toThrow(
            'Frame 2: No control named "Add condition"',
        );
    });

    it('starts the next entry clean after an edit, without the mouse over anything', async () => {
        const edit = { ...notes, save: 'stale', sheet: { notes: 'From the tablet.' } };
        await capture([
            { ...notes, frame: '1' },
            { ...edit, frame: '2', actions: [type('Keep my draft')] },
            {
                ...notes,
                frame: '3',
                actions: [{ press: 'Roll', random: [0, 0], shows: 'Rolled 1 and 1' }],
            },
            { ...notes, frame: '4' },
            { ...edit, frame: '5', actions: [type('Keep my draft')] },
        ]);

        expect(shot('4').equals(shot('1'))).toBe(true);

        expect(shot('5').equals(shot('2'))).toBe(true);
    });

    it('brings the last text into view and leaves nothing hovered or blinking', async () => {
        const seen = {};
        smokeTest.mockImplementation(async (tab) => {
            const { send } = tab;
            tab.send = async (method, params) => {
                if (method === 'Page.captureScreenshot') {
                    seen.keep = await tab.evaluate(
                        'window.keep?.getBoundingClientRect().bottom <= innerHeight',
                    );
                    seen.hovered = await tab.evaluate(`document.querySelectorAll(':hover').length`);
                    seen.caret = await tab.evaluate('getComputedStyle(document.body).caretColor');
                }
                return send(method, params);
            };
        });
        await capture([
            // Only a seeded entry runs the smoke test, which this uses to get at the tab.
            { ...sheet, frame: '1' },
            {
                ...notes,
                frame: '2',
                save: 'stale',
                sheet: { notes: 'Newer.' },
                actions: [
                    { press: 'Roll', random: [0, 0], shows: 'Rolled 1 and 1' },
                    type('Keep my draft'),
                ],
            },
        ]);

        expect(seen).toEqual({ keep: true, hovered: 0, caret: 'rgba(0, 0, 0, 0)' });
    });

    it.each([
        ['is missing', { press: 'Rest', shows: 'Short rest' }, 'No control named "Rest"'],
        ['is hidden', { press: 'Gone', shows: 'Short rest' }, 'No control named "Gone"'],
        ['has a namesake', { press: 'Edit', shows: 'Done' }, '2 controls named "Edit"'],
        ['leads nowhere', { press: 'Roll', shows: 'Saving' }, '"Saving" never appeared'],
        ['changes nothing', { press: 'Roll', shows: 'Saving throws' }, '"Saving throws" was there'],
    ])('names the frame when the control %s', async (_case, action, message) => {
        await expect(capture([{ ...notes, frame: '27', actions: [action] }])).rejects.toThrow(
            `Frame 27: ${message}`,
        );
    });

    const press = { press: 'Roll', shows: 'Rolled' };

    it.each([
        ['no shows', { actions: [{ press: 'Roll' }] }, 'each action needs'],
        [
            'neither press nor type',
            { actions: [{ pres: 'Roll', shows: 'Rolled' }] },
            'each action needs',
        ],
        [
            'no field to type in',
            { actions: [{ type: '15', shows: 'Spend 15' }] },
            'each action needs',
        ],
        [
            'both press and type',
            { actions: [{ ...press, ...type('Rolled') }] },
            'each action needs',
        ],
        ['a name that is no text', { actions: [{ ...press, press: 12 }] }, 'each action needs'],
        ['a press past the edge', { actions: [{ ...press, at: 1 }] }, 'each action needs'],
        ['typing at a place', { actions: [{ ...type('Rolled'), at: 0.2 }] }, 'each action needs'],
        ['an empty action', { actions: [null] }, 'each action needs'],
        ['a random number over 1', { actions: [{ ...press, random: [1.2] }] }, 'each action needs'],
        ['random typing', { actions: [{ ...type('Rolled'), random: null }] }, 'each action needs'],
        ['a list of saves', { save: ['saved'], actions: [press] }, 'unknown save "saved"'],
        ['one random number', { actions: [{ ...press, random: 0.7 }] }, 'each action needs'],
        ['actions that are no list', { actions: null }, 'actions must be a list'],
        [
            'actions but no route',
            { route: undefined, actions: [press] },
            'actions and save need a route',
        ],
        ['one preview', { previews: 'Rest', actions: [press] }, 'previews must be a list'],
        ['a preview nobody has', { previews: ['Rest'], actions: [press] }, 'no rest called "Rest"'],
        [
            'no sheet to go stale',
            { previews: ['stale'], actions: [press] },
            'a stale preview needs "sheet"',
        ],
        ['no sheet to save', { save: 'saved', actions: [press] }, 'save "saved" needs "sheet"'],
        ['actions on seeded data', { data: 'seeded', actions: [press] }, 'actions need fixtures'],
        [
            'an unknown save',
            { save: 'conflict', actions: [press] },
            'unknown save "conflict", not held',
        ],
    ])('refuses an entry with %s before building anything', async (_case, mistake, message) => {
        await expect(capture([{ ...notes, frame: '27', ...mistake }])).rejects.toThrow(
            `Frame 27: ${message}`,
        );

        expect(withWebBuild).not.toHaveBeenCalled();
    });
});

describe('a rest', () => {
    const LONG = 'food and drink lower exhaustion, and Hex ends on a long rest';
    const SHORT = 'a staged roll of 6 and 5 heals to the maximum';
    const rest = { viewport: '390x812', route: '/rest', data: 'fixtures' };
    const press = (shows) => ({ press: 'Preview', shows });
    const dice = (current) => ({ resources: { 'brenna-res-hit-dice': { current } } });

    it('starts from the sheet the entry gives', async () => {
        await capture([
            {
                ...rest,
                frame: '74',
                given: { exhaustion_level: 2, ...dice(3) },
                shows: 'Brenna Duskhollow 0, exhaustion 2, dice 3',
            },
            { ...rest, frame: '12', shows: 'Brenna Duskhollow 0, exhaustion 0, dice 4' },
        ]);

        expect(railsRequests).toEqual([]);
    });

    it('is previewed in the order listed, and the last one again', async () => {
        const own = { length: 'my own', changes: [] };
        await capture([
            {
                ...rest,
                frame: '75',
                shows: 'Brenna Duskhollow 0, exhaustion 0, dice 4',
                previews: [SHORT, 'stale', LONG, own],
                sheet: dice(3),
                actions: [
                    press('short rest from 0'),
                    press('stale_version'),
                    press('long rest from 1'),
                    press('my own rest from 1'),
                ],
            },
        ]);

        expect(railsRequests).toEqual([]);
    });
});

it('names the frame whose text never appears', async () => {
    await expect(capture([{ ...sheet, frame: 't3', shows: 'Prayer book' }])).rejects.toThrow(
        'Frame t3: "Prayer book" never appeared',
    );
});

it('names the frame when its screenshot fails', async () => {
    smokeTest.mockImplementation(async (tab) => {
        const { send } = tab;
        tab.send = async (method, params) => {
            if (method === 'Page.captureScreenshot') throw new Error('No screenshot');
            return send(method, params);
        };
    });

    await expect(capture([{ ...sheet, frame: 't3' }])).rejects.toThrow('Frame t3: No screenshot');
});

it.each([
    ['no text to wait for', { shows: undefined }, 'Frame 2: add "shows"'],
    ['an unknown state', { state: 'compacted' }, 'Frame 2: unknown state "compacted"'],
    ['an empty state', { state: '' }, 'Frame 2: unknown state ""'],
    ['a misspelled data source', { data: 'seed' }, 'Frame 2: unknown data "seed", not fixtures'],
    ['an unknown tab', { tab: 'skills' }, 'Frame 2: unknown tab "skills", not play, stats'],
    ['an empty data source', { data: '' }, 'Frame 2: unknown data ""'],
])('refuses an entry with %s before building anything', async (_case, mistake, message) => {
    await expect(capture([{ ...sheet, frame: '2', ...mistake }])).rejects.toThrow(message);

    expect(withWebBuild).not.toHaveBeenCalled();
});

it('answers from the fixtures when an entry leaves its data out', async () => {
    const { data: _seeded, ...entry } = sheet;
    await capture([{ ...entry, frame: '44', route: '/characters/thorn', shows: 'Thorn Grimsby' }]);

    expect(readdirSync(output)).toEqual(['44-app.png']);

    expect(railsRequests).toEqual([]);

    expect(smokeTest).not.toHaveBeenCalled();

    expect(resizeTest).not.toHaveBeenCalled();
});

it.each(['/component-library', '/component-library?section=Spinner'])(
    'shares one release build, and makes a development one only for %s',
    async (libraryRoute) => {
        const fixtures = { ...sheet, data: 'fixtures', route: '/characters/thorn', shows: 'Thorn' };
        await capture([
            { ...fixtures, frame: '44' },
            { ...sheet, frame: '6', data: undefined, route: libraryRoute, shows: '404' },
            { ...sheet, frame: '61', data: 'fixtures', route: '/characters/missing', shows: '404' },
        ]);
        const builds = withWebBuild.mock.calls.map(([options]) => options);

        expect(builds).toEqual([{ dev: false }, { dev: true }]);

        expect(readdirSync(output).sort()).toEqual(['44-app.png', '6-app.png', '61-app.png']);

        expect(smokeTest).not.toHaveBeenCalled();

        withWebBuild.mockClear();
        await capture([{ ...fixtures, frame: '44' }]);

        expect(withWebBuild).toHaveBeenCalledTimes(1);
    },
);

it.each([
    ['a desktop frame', '/characters/4'],
    // Its own build has no API to test, so the release build is made for the smoke test alone.
    ['only the component library', '/component-library'],
])(
    'runs the seeded smoke test first at phone size with %s, and stops if it fails',
    async (_case, route) => {
        let size;
        smokeTest.mockImplementation(async (tab) => {
            size = await tab.evaluate('innerWidth + "x" + innerHeight');
            throw new Error('Stats must stay selected');
        });

        await expect(
            capture([{ ...sheet, frame: 'd1', route, viewport: '1440x900' }]),
        ).rejects.toThrow('Stats must stay selected');

        expect(size).toBe('390x812');

        expect(withWebBuild.mock.calls.map(([options]) => options)).toEqual([{ dev: false }]);

        expect(existsSync(path.join(output, 'd1-app.png'))).toBe(false);
    },
);

it('resizes the seeded sheet after the phone test, then goes back to 2x', async () => {
    const ran = [];
    smokeTest.mockImplementation(async () => ran.push('phone'));
    resizeTest.mockImplementation(async (tab) => {
        ran.push('resize');
        await tab.send('Emulation.setDeviceMetricsOverride', {
            width: 820,
            height: 600,
            deviceScaleFactor: 1,
            mobile: false,
        });
    });
    await capture([{ ...sheet, frame: '1' }]);

    expect(ran).toEqual(['phone', 'resize']);

    expect(size(shot('1'))).toEqual([780, 1624]);
});

describe('with mockups', () => {
    let mockups;

    beforeEach(() => {
        const actual = jest.requireActual('./mockup-frames');
        captureMockups.mockImplementation(actual.captureMockups);
        findFrame.mockImplementation(actual.findFrame);
        mockups = writeGallery(mkdtempSync(path.join(tmpdir(), 'capture-mockups-')));
    });

    afterEach(() => rmSync(mockups, { recursive: true, force: true }));

    const fixtures = { mockup: 'gallery', route: '/characters/thorn', shows: 'Thorn Grimsby' };

    it('takes every mockup and app shot in one Chromium', async () => {
        // Counts each start, then hands over to the real browser.
        const starts = path.join(mockups, 'starts');
        const stub = `#!/usr/bin/env bash
echo start >> '${starts}'
PATH="\${PATH#*:}" exec chromium "$@"
`;
        writeFileSync(path.join(mockups, 'chromium'), stub, { mode: 0o755 });
        const searchPath = env.PATH;
        env.PATH = `${mockups}${path.delimiter}${searchPath}`;
        try {
            await captureFrames({
                entries: [
                    { frame: '1', mockup: 'gallery', mockupScroll: 690 },
                    { ...fixtures, frame: '2', viewport: '390x812' },
                    { ...fixtures, frame: 'd1', viewport: '1440x900' },
                    {
                        ...fixtures,
                        frame: 't2',
                        viewport: '820x1180',
                        route: '/component-library',
                        shows: '404',
                    },
                ],
                output,
                api,
                mockups,
            });
        } finally {
            env.PATH = searchPath;
        }
        const pictures = [
            '1-mockup.png',
            '2-app.png',
            '2-mockup.png',
            'd1-app.png',
            'd1-mockup.png',
            't2-app.png',
            't2-mockup.png',
        ];

        expect(readdirSync(output).sort()).toEqual(pictures);

        expect(size(readFileSync(path.join(output, 't2-mockup.png')))).toEqual([1640, 2360]);

        expect(readFileSync(starts, 'utf8')).toBe('start\n');
    });

    it('scrolls a mockup down, and builds no app for mockups alone', async () => {
        const entry = { frame: '1', mockup: 'gallery' };
        await captureFrames({ entries: [entry], output, api, mockups });
        const top = readFileSync(path.join(output, '1-mockup.png'));
        await captureFrames({ entries: [{ ...entry, mockupScroll: 690 }], output, api, mockups });

        expect(readFileSync(path.join(output, '1-mockup.png')).equals(top)).toBe(false);

        expect(withWebBuild).not.toHaveBeenCalled();
    });

    it('refuses a mockup frame that does not exist before taking anything', async () => {
        const entries = [
            { ...fixtures, frame: '1', viewport: '390x812' },
            { ...fixtures, frame: 'd9', viewport: '1440x900' },
        ];

        await expect(captureFrames({ entries, output, api, mockups })).rejects.toThrow(
            'No frame d9 in gallery.html',
        );

        expect(readdirSync(output)).toEqual([]);
    });
});
