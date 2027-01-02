const brenna = require('../../contracts/character-sheet/brenna.json');
const rests = require('../../contracts/character-sheet/writes/rest.json');
const { withBrowser } = require('./a11y/check-pages');
const { arrivalTest, countersTest, notesTest, resizeTest, smokeTest } = require('./sheet-smoke');
const { overlayTest } = require('./overlay-smoke');
const { withWebBuild } = require('./web-build');

// The smoke test opens the seeded id, so the fixture answers under it too.
const BRENNA_ID = '4';
const sheet = { ...brenna, id: BRENNA_ID };
const summary = {
    id: BRENNA_ID,
    name: brenna.name,
    ancestry: brenna.ancestry,
    classes: brenna.classes.map(({ name, level, subclass_name }) => ({
        name,
        level,
        subclass_name,
    })),
    total_level: brenna.total_level,
    hit_points: brenna.hit_points,
};

/** Two of Brenna's hit dice, without a roll. */
const { preview } = rests.find(
    ({ name }) => name === 'a short rest can be previewed on an estimate but not taken on one',
);

/**
 * Answers the list with Brenna alone, her sheet by id, and every rest with the same preview, so no Rails
 * server is needed.
 */
function reply(url) {
    if (url.pathname === '/api/v1/characters') {
        return { status: 200, body: { characters: [summary], drafts: [] } };
    }
    if (url.pathname === `/api/v1/characters/${BRENNA_ID}`) return { status: 200, body: sheet };

    if (url.pathname.endsWith('/rest/preview')) return { status: 200, body: preview };

    return { status: 404, body: { error: { code: 'not_found', message: 'Not found' } } };
}

/**
 * Runs the whole-sheet smoke test on every frontend step, against fixture replies at phone size,
 * then holds a sheet's reply back, then resizes the sheet, then edits its notes, then spends its uses,
 * then opens the component library's sheets and panels. `bin/compare-frames` runs the first and third
 * against Rails for steps with seeded frames.
 */
async function main() {
    await withWebBuild({ dev: true }, (origin, apiOrigin) =>
        withBrowser(async (tab) => {
            await tab.send('Emulation.setDeviceMetricsOverride', {
                width: 390,
                height: 812,
                deviceScaleFactor: 1,
                mobile: false,
            });
            await tab.answerApi(apiOrigin, reply);
            await smokeTest(tab, origin);
            await arrivalTest(tab, origin, apiOrigin, reply);
            await resizeTest(tab, origin);
            await notesTest(tab, origin, apiOrigin, reply);
            await countersTest(tab, origin, apiOrigin, reply);
            await overlayTest(tab, origin);
            console.log('Sheet smoke test passed');
        }),
    );
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
