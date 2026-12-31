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
 * Each frame in a mockup, as its template's `id` and its window's `size`. Phones come first, then desktops
 * and tablets. The gallery's own list numbers them, because its templates can be in another order.
 *
 * @param mockup - The mockup's name, without `.html`.
 * @param mockups - The folder of mockups.
 */
function listFrames(mockup, mockups) {
    const file = path.join(mockups, `${mockup}.html`);
    if (!existsSync(file)) throw new Error(`No mockup called ${mockup}`);

    const html = readFileSync(file, 'utf8');
    const templates = new Map(
        [...html.matchAll(/id="tpl-([\w-]+)"(?: data-size="(\d+x\d+)")?/g)].map(([, id, size]) => [
            id,
            size,
        ]),
    );
    const listed = [...html.matchAll(/\{id:\s*'([\w-]+)'/g)]
        .map(([, id]) => id)
        .filter((id) => templates.has(id));
    return new Map(
        Object.entries(SIZES).flatMap(([kind, size]) =>
            listed
                .filter((id) => (id.match(/^([dt])-/)?.[1] ?? '') === kind)
                .map((id, index) => [
                    `${kind}${index + 1}`,
                    { id, size: templates.get(id) ?? size },
                ]),
        ),
    );
}

/** Finds a shot's frame, as `listFrames` gives it. Throws when the mockup or frame doesn't exist. */
function findFrame({ mockup, frame }, mockups = MOCKUPS) {
    const found = listFrames(mockup, mockups).get(frame);
    if (!found) throw new Error(`No frame ${frame} in ${mockup}.html`);
    return found;
}

/** Runs one frame's capture, and adds the frame to the message if any part of it fails. */
async function namingFrame(frame, take) {
    try {
        return await take();
    } catch (cause) {
        throw new Error(`Frame ${frame}: ${cause.message}`, { cause });
    }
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
    let html;
    // Served rather than opened as a file, because a snap Chromium can't read hidden folders or /tmp.
    const server = createServer(({ url }, response) => {
        const { pathname } = new URL(url, 'http://127.0.0.1');
        if (!path.extname(pathname)) {
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            response.end(html);
        } else if (existsSync(path.join(mockups, pathname))) {
            response.end(readFileSync(path.join(mockups, pathname)));
        } else {
            response.writeHead(404).end();
        }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');

    try {
        await setMotion(tab, 'reduce');
        for (const shot of shots) {
            const { mockup, frame, query } = shot;
            const { id, size } = findFrame(shot, mockups);
            html = onlyFrame(path.join(mockups, `${mockup}.html`), id);
            const missing = missingFiles(html, mockups);
            // `all` builds the screen at once, instead of when it comes into view. `frame` only makes the
            // address different from the last page's.
            const url = `http://127.0.0.1:${server.address().port}/${mockup}?all&frame=${frame}${query ? `&${query}` : ''}`;
            const image = await namingFrame(frame, async () => {
                // The mockups name Google's copy of a font as a second choice, which can change.
                if (missing.length > 0)
                    throw new Error(`No file mockups/${missing.join(', mockups/')}`);
                await resize(tab, size);
                await tab.send('Page.navigate', { url });
                await waitForSelector(tab, `[data-ready="${url}"]`);
                return tab.send('Page.captureScreenshot');
            });
            await save(shot, Buffer.from(image.data, 'base64'));
        }
        await setMotion(tab, '');
    } finally {
        server.close();
        server.closeAllConnections();
    }
}

/**
 * The stored files a page's styles name that aren't in the folder. Checked before drawing, because Chromium
 * only asks for a font when the frame has text in it, so the gallery's other fonts could go missing unseen.
 */
function missingFiles(html, mockups) {
    return [...html.matchAll(/url\(\s*(['"]?)(fonts\/[^'")]+?)\1\s*\)/g)]
        .map(([, , file]) => file)
        .filter((file) => !existsSync(path.join(mockups, file)));
}

/**
 * A gallery's page with one frame in it and `mockup-page.js` at its end. The gallery leaves out frames
 * that have no template, and building all of them takes seconds. The page stays hidden until the script
 * shows it, because Chromium rounds edges by where they were first painted. Fonts that arrive after that
 * would move some by a pixel in one picture and not the next.
 */
function onlyFrame(file, frameId) {
    const script = readFileSync(path.join(__dirname, 'mockup-page.js'), 'utf8');
    return readFileSync(file, 'utf8')
        .replace(/id="tpl-(?!part-)([\w-]+)"/g, (tag, id) => (id === frameId ? tag : ''))
        .replace('<body', (tag) => `<style>html { visibility: hidden; }</style>${tag}`)
        .replace('</body>', () => `<script>${script}</script></body>`);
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

    const frames = chosen.length > 0 ? chosen : [...listFrames(mockup, MOCKUPS).keys()];
    const shots = frames.map((frame) => ({ mockup, frame, query: process.env.QUERY }));
    for (const shot of shots) findFrame(shot);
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

module.exports = { captureMockups, findFrame, namingFrame, resize, withCaptureBrowser };
