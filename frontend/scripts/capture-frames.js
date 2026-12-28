const { writeFileSync } = require('node:fs');
const path = require('node:path');

const alarra = require('../../contracts/character-sheet/alarra.json');
const brenna = require('../../contracts/character-sheet/brenna.json');
const thorn = require('../../contracts/character-sheet/thorn.json');
const vesper = require('../../contracts/character-sheet/vesper.json');
const { waitForText } = require('./a11y/check-pages');
const {
    captureMockups,
    findFrame,
    namingFrame,
    resize,
    withCaptureBrowser,
} = require('./mockup-frames');
const {
    collapsePlate,
    openPage,
    resizeTest,
    scrollToSkills,
    showTab,
    smokeTest,
} = require('./sheet-smoke');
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
const STATES = ['compact', 'skills', ...Object.keys(STATE_REPLIES)];
const TABS = ['play', 'stats', 'spells', 'gear', 'character'];
/** Where an entry's API replies come from. One that leaves `data` out gets the fixtures. */
const DATA_SOURCES = ['fixtures', 'seeded'];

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
 * Screenshots each entry's mockup frame as `<frame>-mockup.png`, then the app as `<frame>-app.png` for
 * those with a route, all in one Chromium. Every app shot shares one release build, apart from the
 * component library's, which only a development build has.
 *
 * @param options.entries - The step's manifest entries, in capture order. `frontend/README.md`
 *   describes their fields.
 * @param options.output - An existing folder for the screenshots.
 * @param options.api - The API origin the release build calls, which only seeded entries reach.
 * @param options.mockups - The folder of mockups. Defaults to the repository's.
 */
async function captureFrames({ entries, output, api, mockups }) {
    for (const entry of entries) findFrame(entry, mockups);

    const appEntries = entries.filter(({ route }) => route);
    for (const { frame, shows, tab, state, data } of appEntries) {
        if (!shows) throw new Error(`Frame ${frame}: add "shows", text that's on the loaded page`);
        if (state !== undefined && !STATES.includes(state)) {
            throw new Error(`Frame ${frame}: unknown state "${state}", not ${STATES.join(', ')}`);
        }
        if (tab !== undefined && !TABS.includes(tab)) {
            throw new Error(`Frame ${frame}: unknown tab "${tab}", not ${TABS.join(', ')}`);
        }
        // Any other value would get the fixtures, so a typo in "seeded" would skip Rails unnoticed.
        if (data !== undefined && !DATA_SOURCES.includes(data)) {
            throw new Error(
                `Frame ${frame}: unknown data "${data}", not ${DATA_SOURCES.join(', ')}`,
            );
        }
    }

    const isLibrary = ({ route }) => route.split('?')[0] === '/component-library';
    // The smoke tests need the release build, even when that has no frames of its own.
    const seeded = appEntries.some(({ data }) => data === 'seeded');
    const builds = [
        { dev: false, smoke: seeded, frames: appEntries.filter((entry) => !isLibrary(entry)) },
        { dev: true, smoke: false, frames: appEntries.filter(isLibrary) },
    ];
    await withCaptureBrowser(async (tab) => {
        const shots = entries.map(({ mockup, frame, mockupScroll }) => ({
            mockup,
            frame,
            query: mockupScroll && `scroll=${mockupScroll}`,
        }));
        await captureMockups(tab, shots, {
            mockups,
            save: ({ frame }, png) => writeFileSync(path.join(output, `${frame}-mockup.png`), png),
        });

        for (const { dev, smoke, frames } of builds) {
            if (!smoke && frames.length === 0) continue;

            await withWebBuild({ dev }, async (origin) => {
                if (smoke) {
                    await resize(tab, '390x812');
                    await smokeTest(tab, origin);
                    await resizeTest(tab, origin);
                    console.log('Seeded sheet smoke tests passed');
                }
                for (const entry of frames) {
                    const image = await namingFrame(entry.frame, () =>
                        capture(tab, { origin, api, entry }),
                    );
                    writeFileSync(path.join(output, `${entry.frame}-app.png`), image, 'base64');
                }
            });
        }
    });
}

/** Loads an entry's route in its state, and resolves to the screenshot in base64. */
async function capture(tab, { origin, api, entry }) {
    const { frame, viewport, data, state } = entry;
    console.log('Capturing frame', frame);
    await resize(tab, viewport);
    const reply = STATE_REPLIES[state] ?? (data === 'seeded' ? null : fixtureReply);
    if (reply) await tab.answerApi(api, reply);
    else await tab.send('Fetch.disable');

    await showEntry(tab, origin, entry);
    await tab.evaluate(
        'document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))',
    );
    const { data: image } = await tab.send('Page.captureScreenshot');
    return image;
}

/** Opens an entry's route, then its tab, and scrolls as its state asks. */
async function showEntry(tab, origin, { route, shows, tab: section, state }) {
    await openPage(tab, origin + route);
    if (section) await showTab(tab, section, shows);
    else await waitForText(tab, shows);

    if (state === 'compact') {
        await collapsePlate(tab);
        // Bring the first row back into view without reaching the 16-point expansion threshold.
        await tab.evaluate(`document.querySelector('[data-testid="sheet-scroll"]').scrollTop = 17`);
    }
    if (state === 'skills') await scrollToSkills(tab);
}

/** Captures one step for `bin/compare-frames`, given the output folder, step id and manifest. */
async function main([output, step, manifest]) {
    await captureFrames({
        entries: require(manifest)[step],
        output,
        api: process.env.EXPO_PUBLIC_API_URL,
    });
}

if (require.main === module) {
    main(process.argv.slice(2)).catch((failure) => {
        console.error(failure);
        process.exitCode = 1;
    });
}

module.exports = { captureFrames };
