const { once } = require('node:events');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const path = require('node:path');

const { withBrowser, waitForSelector } = require('./a11y/check-pages');

const REPOSITORY = path.resolve(__dirname, '../..');
const MOCKUPS = path.join(REPOSITORY, 'mockups');

/**
 * Draws at 2x. DevTools can emulate the scale instead, but rounds layout differently, which moves
 * text and edges by a pixel. The app and its mockups have to round alike to be compared.
 */
const SCALE_FLAG = '--force-device-scale-factor=2';

/** The window each kind of frame gets, in points, unless its template has a `data-size`. */
const SIZES = { '': '390x812', d: '1440x900', t: '1180x820' };

/** Runs a capture in one Chromium that draws at 2x without scrollbars, given its tab. */
async function withCaptureBrowser(run) {
    // Ctrl-C reaches Chromium too. Its stopping ends this run, through the cleanup in withBrowser.
    const ignoreSignal = () => {};
    process.on('SIGINT', ignoreSignal);
    try {
        return await withBrowser(
            async (tab) => {
                await tab.send('Emulation.setScrollbarsHidden', { hidden: true });
                return run(tab);
            },
            [SCALE_FLAG],
        );
    } finally {
        process.off('SIGINT', ignoreSignal);
    }
}

/** Sizes the window in points, such as `390x812`, at the browser's own scale. */
function resize(tab, viewport) {
    const [width, height] = viewport.split('x').map(Number);
    return tab.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 0,
        mobile: false,
    });
}

/**
 * Each frame in a mockup and its window size, phones first, then desktops and tablets. Frames are
 * numbered in the order of their templates. Phones are `1`, desktops `d1` and tablets `t1`.
 *
 * @param mockup - The mockup's name, without `.html`.
 * @param mockups - The folder of mockups.
 */
function frameSizes(mockup, mockups) {
    const file = path.join(mockups, `${mockup}.html`);
    if (!existsSync(file)) throw new Error(`No mockup called ${mockup}`);

    const templates = [
        ...readFileSync(file, 'utf8').matchAll(/id="tpl-([\w-]+)"(?: data-size="(\d+x\d+)")?/g),
    ];
    const kindOf = (id) => id.match(/^(part|d|t)-/)?.[1] ?? '';
    return new Map(
        Object.keys(SIZES).flatMap((kind) =>
            templates
                .filter(([, id]) => kindOf(id) === kind)
                .map(([, , size], index) => [`${kind}${index + 1}`, size ?? SIZES[kind]]),
        ),
    );
}

/** Returns a frame's window size, such as `390x812`. Throws when the mockup or frame doesn't exist. */
function checkFrame({ mockup, frame }, mockups = MOCKUPS) {
    const size = frameSizes(mockup, mockups).get(frame);
    if (!size) throw new Error(`No frame ${frame} in ${mockup}.html`);
    return size;
}

/**
 * Takes mockup frames one after another in a tab, each on a fresh page with reduced motion, which lands
 * dice on their drawn faces and stops spinners. Motion is back on for whatever uses the tab next.
 *
 * @param tab - A tab from `withCaptureBrowser`.
 * @param shots - The `mockup` and `frame` of each picture. `query` is optional, and is added to the
 *   page's address: `hits` paints hit areas and `scroll=690` scrolls a phone down that many points.
 * @param options.mockups - The folder of mockups. Defaults to the repository's.
 * @param options.save - Called with each shot and its PNG, as soon as it's taken.
 */
async function captureMockups(tab, shots, { mockups = MOCKUPS, save }) {
    const isolate = `<script>${readFileSync(path.join(__dirname, 'mockup-page.js'), 'utf8')}</script>`;
    // Served rather than opened as a file, because a snap Chromium can't read hidden folders or /tmp.
    const server = createServer((request, response) => {
        const file = path.join(mockups, new URL(request.url, 'http://127.0.0.1').pathname);
        if (!file.endsWith('.html')) return response.writeHead(404).end();

        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        // A replacement function, because the text of a replacement string can have its own meaning.
        response.end(readFileSync(file, 'utf8').replace('</body>', (end) => isolate + end));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');

    try {
        await setMotion(tab, 'reduce');
        for (const shot of shots) {
            const { mockup, frame, query } = shot;
            await resize(tab, checkFrame(shot, mockups));
            // `all` builds every screen, because the gallery otherwise builds only those near the window.
            const url = `http://127.0.0.1:${server.address().port}/${mockup}.html?all&frame=${frame}${query ? `&${query}` : ''}`;
            await tab.send('Page.navigate', { url });
            await waitForSelector(tab, `[data-ready="${url}"]`).catch((cause) => {
                throw new Error(`Frame ${frame}: the mockup never finished loading`, { cause });
            });
            const { data } = await tab.send('Page.captureScreenshot');
            await save(shot, Buffer.from(data, 'base64'));
        }
        await setMotion(tab, '');
    } finally {
        server.close();
        server.closeAllConnections();
    }
}

/** Sets the page's `prefers-reduced-motion`. An empty value goes back to the browser's own. */
function setMotion(tab, value) {
    return tab.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value }],
    });
}

/** Takes frames for `mockups/shoot.sh`, given the mockup's name and its frames, or none for all of them. */
async function main([mockup, ...chosen]) {
    if (!mockup) throw new Error('Usage: mockups/shoot.sh <mockup-name> [frames]');

    const frames = chosen.length > 0 ? chosen : [...frameSizes(mockup, MOCKUPS).keys()];
    const shots = frames.map((frame) => ({ mockup, frame, query: process.env.QUERY }));
    for (const shot of shots) checkFrame(shot);
    mkdirSync(path.join(MOCKUPS, 'shots'), { recursive: true });
    await withCaptureBrowser((tab) =>
        captureMockups(tab, shots, {
            save({ frame }, png) {
                const file = path.join(MOCKUPS, 'shots', `${mockup}-${frame}.png`);
                writeFileSync(file, png);
                console.log(path.relative(REPOSITORY, file));
            },
        }),
    );
}

if (require.main === module) {
    main(process.argv.slice(2)).catch((failure) => {
        console.error(failure.message);
        process.exitCode = 1;
    });
}

module.exports = { captureMockups, checkFrame, resize, withCaptureBrowser };
