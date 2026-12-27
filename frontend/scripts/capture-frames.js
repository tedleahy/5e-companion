const { writeFileSync } = require('node:fs');
const path = require('node:path');

const alarra = require('../../contracts/character-sheet/alarra.json');
const brenna = require('../../contracts/character-sheet/brenna.json');
const thorn = require('../../contracts/character-sheet/thorn.json');
const vesper = require('../../contracts/character-sheet/vesper.json');
const { withBrowser, waitForText } = require('./a11y/check-pages');
const { smokeTest, collapsePlate } = require('./sheet-smoke');
const { withWebBuild } = require('./web-build');

const CHARACTERS = '/api/v1/characters';
/** Highest level first, then by name, as the API sorts them by default. */
const SHEETS = [thorn, alarra, vesper, brenna];

/** API replies for the states that need one, whatever the entry's data. See `answerApi`. */
const STATE_REPLIES = {
    loading: () => null,
    failed: () => ({ networkError: 'ConnectionRefused' }),
    unauthorized: () => error(401, 'unauthorized'),
};
const STATES = ['compact', ...Object.keys(STATE_REPLIES)];
/** Where an entry's API replies come from. One that leaves `data` out gets the fixtures. */
const DATA_SOURCES = ['fixtures', 'seeded'];

/**
 * Draws at 2x, as `mockups/shoot.sh` does. DevTools can emulate the scale instead, but rounds
 * layout differently, which moves text and edges by a pixel against the mockup.
 */
const SCALE_FLAG = '--force-device-scale-factor=2';

/** Answers the list and each sheet from the golden fixtures, as the app's fixture mode does. */
function fixtureReply({ pathname }) {
    if (pathname === CHARACTERS) return { status: 200, body: { characters: SHEETS, drafts: [] } };

    const sheet = SHEETS.find(({ id }) => pathname === `${CHARACTERS}/${id}`);
    return sheet ? { status: 200, body: sheet } : error(404, 'not_found');
}

function error(status, code) {
    return { status, body: { error: { code, message: 'Capture reply' } } };
}

/**
 * Screenshots the app for each entry, as `<frame>-app.png`. Every entry shares one release build,
 * apart from the component library's, which only a development build has.
 *
 * @param options.entries - The step's manifest entries that have a route, in capture order.
 *   `frontend/README.md` describes their fields.
 * @param options.output - An existing folder for the screenshots.
 * @param options.api - The API origin the release build calls, which only seeded entries reach.
 */
async function captureFrames({ entries, output, api }) {
    for (const { frame, shows, state, data } of entries) {
        if (!shows) throw new Error(`Frame ${frame}: add "shows", text that's on the loaded page`);
        if (state !== undefined && !STATES.includes(state)) {
            throw new Error(`Frame ${frame}: unknown state "${state}", not ${STATES.join(', ')}`);
        }
        // Any other value would get the fixtures, so a typo in "seeded" would skip Rails unnoticed.
        if (data !== undefined && !DATA_SOURCES.includes(data)) {
            throw new Error(
                `Frame ${frame}: unknown data "${data}", not ${DATA_SOURCES.join(', ')}`,
            );
        }
    }

    const isLibrary = ({ route }) => route.split('?')[0] === '/component-library';
    // The smoke test needs the release build, even when that has no frames of its own.
    const seeded = entries.some(({ data }) => data === 'seeded');
    const builds = [
        { dev: false, smoke: seeded, frames: entries.filter((entry) => !isLibrary(entry)) },
        { dev: true, smoke: false, frames: entries.filter(isLibrary) },
    ];
    for (const { dev, smoke, frames } of builds) {
        if (!smoke && frames.length === 0) continue;

        await withWebBuild({ dev }, (origin) =>
            withBrowser(
                async (tab) => {
                    await tab.send('Emulation.setScrollbarsHidden', { hidden: true });
                    if (smoke) {
                        await resize(tab, '390x812');
                        await smokeTest(tab, origin);
                        console.log('Seeded sheet smoke test passed');
                    }
                    for (const entry of frames) {
                        const image = await capture(tab, { origin, api, entry });
                        writeFileSync(path.join(output, `${entry.frame}-app.png`), image, 'base64');
                    }
                },
                [SCALE_FLAG],
            ),
        );
    }
}

/** Loads an entry's route in its state, and resolves to the screenshot in base64. */
async function capture(tab, { origin, api, entry }) {
    const { frame, route, viewport, data, shows, state } = entry;
    console.log('Capturing frame', frame);
    // Empty the last page, so that `shows` can't match its text while the next one loads.
    await tab.evaluate('document.body.replaceChildren()');
    await resize(tab, viewport);
    const reply = STATE_REPLIES[state] ?? (data === 'seeded' ? null : fixtureReply);
    if (reply) await tab.answerApi(api, reply);
    else await tab.send('Fetch.disable');

    await tab.send('Page.navigate', { url: origin + route });
    await waitForText(tab, shows).catch((cause) => {
        throw new Error(`Frame ${frame}: ${cause.message}`, { cause });
    });
    if (state === 'compact') {
        await collapsePlate(tab);
        // Bring the first row back into view without reaching the 16-point expansion threshold.
        await tab.evaluate(`document.querySelector('[data-testid="sheet-scroll"]').scrollTop = 17`);
    }
    await tab.evaluate(
        'document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))',
    );
    const { data: image } = await tab.send('Page.captureScreenshot');
    return image;
}

/** Sizes the window in points, such as `390x812`. */
function resize(tab, viewport) {
    const [width, height] = viewport.split('x').map(Number);
    return tab.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        // Keeps the browser's own scale.
        deviceScaleFactor: 0,
        mobile: false,
    });
}

/** Captures one step for `bin/compare-frames`, given the output folder, step id and manifest. */
async function main([output, step, manifest]) {
    const entries = require(manifest)[step].filter(({ route }) => route);
    await captureFrames({ entries, output, api: process.env.EXPO_PUBLIC_API_URL });
}

if (require.main === module) {
    main(process.argv.slice(2)).catch((failure) => {
        console.error(failure);
        process.exitCode = 1;
    });
}

module.exports = { captureFrames };
