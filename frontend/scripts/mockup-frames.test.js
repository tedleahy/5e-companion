/** @jest-environment node */

const { spawnSync } = require('node:child_process');
const {
    appendFileSync,
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const { captureMockups, findFrame, withCaptureBrowser } = require('./mockup-frames');
const { writeGallery } = require('./mockup-fixture');

jest.setTimeout(30000);

const repository = path.resolve(__dirname, '../..');
let root;
let mockups;

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'mockup-frames-'));
    mockups = writeGallery(path.join(root, 'mockups'));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Takes the frames in one browser. Returns each picture and the text left on its page. */
function capture(shots) {
    return withCaptureBrowser(async (tab) => {
        const taken = [];
        await captureMockups(
            tab,
            shots.map((shot) => ({ mockup: 'gallery', ...shot })),
            {
                mockups,
                save: async (_shot, png) => {
                    const text = await tab.evaluate('document.body.innerText.trim()');
                    taken.push({ png, text: text.split(/\s+/).join(' ') });
                },
            },
        );
        return taken;
    });
}

/** A PNG's width and height, which are four big-endian bytes each, from offset 16. */
function size(png) {
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

it('takes each frame alone at its own size and at 2x', async () => {
    const taken = await capture([
        { frame: '1' },
        { frame: 'd1' },
        { frame: 't1' },
        { frame: 't2' },
        { frame: '2' },
    ]);
    const expected = [
        ['Play Below', [780, 1624]],
        ['Desk play', [2880, 1800]],
        ['Tablet landscape', [2360, 1640]],
        ['Tablet portrait', [1640, 2360]],
        ['Roll 6 Below', [780, 1624]],
    ];

    expect(taken.map(({ png, text }) => [text, size(png)])).toEqual(expected);
});

it('paints hit areas and scrolls for one frame alone', async () => {
    const [plain, hits, scrolled, last] = await capture([
        { frame: '1' },
        { frame: '1', query: 'hits' },
        { frame: '1', query: 'scroll=690' },
        { frame: '1' },
    ]);

    expect(hits.png.equals(plain.png)).toBe(false);

    expect(scrolled.png.equals(plain.png)).toBe(false);

    expect(scrolled.png.equals(hits.png)).toBe(false);

    expect(last.png.equals(plain.png)).toBe(true);
});

it('scrolls phones alone when the query covers wide frames too', async () => {
    const query = 'scroll=690';
    const [phone, scrolled, desktop, tablet, plainDesktop, plainTablet] = await capture([
        { frame: '1' },
        { frame: '1', query },
        { frame: 'd1', query },
        { frame: 't1', query },
        { frame: 'd1' },
        { frame: 't1' },
    ]);

    expect(scrolled.png.equals(phone.png)).toBe(false);

    expect(desktop.png.equals(plainDesktop.png)).toBe(true);

    expect(tablet.png.equals(plainTablet.png)).toBe(true);
});

it('names the frame when its screenshot fails after the page is ready', async () => {
    const taken = withCaptureBrowser((tab) => {
        const { send } = tab;
        tab.send = async (method, params) => {
            if (method === 'Page.captureScreenshot') throw new Error('No screenshot');
            return send(method, params);
        };
        return captureMockups(tab, [{ mockup: 'gallery', frame: 't1' }], { mockups, save() {} });
    });

    await expect(taken).rejects.toThrow('Frame t1: No screenshot');
});

it('lands the dice and holds the spinner still, so pictures repeat', async () => {
    const taken = await capture([{ frame: '2' }, { frame: '2' }, { frame: '2' }]);

    expect(taken[0].text).toBe('Roll 6 Below');

    expect(taken.every(({ png }) => png.equals(taken[0].png))).toBe(true);
});

it('paints nothing until the page is ready, so edges always round the same way', async () => {
    const [first, last] = await withCaptureBrowser(async (tab) => {
        await captureMockups(tab, [{ mockup: 'gallery', frame: '1' }], { mockups, save() {} });
        return tab.evaluate(
            '[document.body.dataset.firstFrame, getComputedStyle(document.body).visibility]',
        );
    });

    expect(first).toBe('hidden');

    expect(last).toBe('visible');
});

/**
 * Gives the test gallery a stored font, drawn from a real one. Returns the font's file.
 *
 * @param quote - The quote mark around the font's address in the page's styles, or none.
 */
function storeFont(quote = '') {
    const file = path.join(mockups, 'fonts/stored.woff2');
    mkdirSync(path.dirname(file));
    cpSync(path.join(repository, 'mockups/fonts/manrope.woff2'), file);
    const style = `<style>@font-face { font-family: Stored; src: url(${quote}fonts/stored.woff2${quote}); } body { font-family: Stored; }</style>`;
    appendFileSync(path.join(mockups, 'gallery.html'), style);
    return file;
}

it('draws with the fonts stored beside the mockup', async () => {
    const [plain] = await capture([{ frame: '1' }]);
    // CSS allows spaces inside `url( )`, which are no part of the file's name.
    storeFont(' ');
    const [first, second] = await capture([{ frame: '1' }, { frame: '1' }]);

    expect(first.png.equals(plain.png)).toBe(false);

    expect(second.png.equals(first.png)).toBe(true);
});

it.each([
    ['no quotes', ''],
    ['single quotes', "'"],
    ['double quotes', '"'],
])(
    'fails when a stored font is missing, instead of drawing another, with %s around its address',
    async (_name, quote) => {
        rmSync(storeFont(quote));

        await expect(capture([{ frame: '1' }])).rejects.toThrow(
            'Frame 1: No file mockups/fonts/stored.woff2',
        );
    },
);

it.each(['character-sheet', 'character-list'])(
    'refuses to take %s without either of its fonts, whatever the frame draws',
    async (mockup) => {
        cpSync(
            path.join(repository, `mockups/${mockup}.html`),
            path.join(mockups, `${mockup}.html`),
        );
        cpSync(path.join(repository, 'mockups/fonts'), path.join(mockups, 'fonts'), {
            recursive: true,
        });

        for (const font of ['manrope', 'space-grotesk']) {
            const file = path.join(mockups, `fonts/${font}.woff2`);
            rmSync(file);
            await expect(capture([{ mockup, frame: '1' }])).rejects.toThrow(
                `Frame 1: No file mockups/fonts/${font}.woff2`,
            );
            cpSync(path.join(repository, `mockups/fonts/${font}.woff2`), file);
        }
    },
);

it.each(['character-sheet', 'character-list'])(
    'takes %s with its own fonts and nothing from the network',
    async (mockup) => {
        const { origin, loaded } = await withCaptureBrowser(async (tab) => {
            await captureMockups(tab, [{ mockup, frame: '1' }], { save() {} });
            return tab.evaluate(`({
                origin: location.origin,
                loaded: performance.getEntriesByType('resource').map(({ name }) => name),
            })`);
        });

        expect(loaded).toContain(`${origin}/fonts/space-grotesk.woff2`);

        expect(loaded.filter((url) => !url.startsWith(origin))).toEqual([]);
    },
);

it('puts motion back once the mockups are taken', async () => {
    const reduced = await withCaptureBrowser(async (tab) => {
        await captureMockups(tab, [{ mockup: 'gallery', frame: '1' }], { mockups, save() {} });
        return tab.evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches`);
    });

    expect(reduced).toBe(false);
});

it.each([
    ['frame', { mockup: 'gallery', frame: 'd2' }, 'No frame d2 in gallery.html'],
    ['mockup', { mockup: 'missing', frame: '1' }, 'No mockup called missing'],
])('names a %s that does not exist', (_what, shot, message) => {
    expect(() => findFrame(shot, mockups)).toThrow(message);
});

/** Runs the real command in a copy that has no front-end packages, from another folder. */
function shoot(args, env = {}) {
    for (const file of ['mockups/shoot.sh', 'frontend/scripts']) {
        cpSync(path.join(repository, file), path.join(root, file), { recursive: true });
    }
    // The copy has no pinned Node, so use the one running this test.
    mkdirSync(path.join(root, 'stubs'));
    writeFileSync(path.join(root, 'stubs/mise'), '#!/bin/sh\nshift 2\nexec "$@"\n', {
        mode: 0o755,
    });
    return spawnSync(path.join(root, 'mockups/shoot.sh'), args, {
        cwd: tmpdir(),
        env: {
            ...process.env,
            PATH: [path.join(root, 'stubs'), path.dirname(process.execPath), process.env.PATH].join(
                path.delimiter,
            ),
            ...env,
        },
        encoding: 'utf8',
    });
}

it('shoots every frame from the command line without front-end packages', () => {
    const { stdout, stderr } = shoot(['gallery']);

    expect(stderr).toBe('');

    expect(stdout.trim().split('\n')).toEqual(
        ['1', '2', 'd1', 't1', 't2'].map((frame) => `mockups/shots/gallery-${frame}.png`),
    );

    expect(size(readFileSync(path.join(mockups, 'shots/gallery-t2.png')))).toEqual([1640, 2360]);
});

it('takes chosen frames and a query from the command line, and refuses a missing frame', () => {
    const plain = shoot(['gallery', '1']);

    expect(plain.stdout).toBe('mockups/shots/gallery-1.png\n');

    const shot = path.join(mockups, 'shots/gallery-1.png');
    const picture = readFileSync(shot);
    rmSync(path.join(root, 'stubs'), { recursive: true });
    shoot(['gallery', '1'], { QUERY: 'hits' });

    expect(readFileSync(shot).equals(picture)).toBe(false);

    rmSync(path.join(root, 'stubs'), { recursive: true });
    const missing = shoot(['gallery', '1', '9']);

    expect(missing.status).toBe(1);

    expect(missing.stderr).toContain('No frame 9 in gallery.html');

    expect(missing.stdout).toBe('');
});
