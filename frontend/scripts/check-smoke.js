const brenna = require('../../contracts/character-sheet/brenna.json');
const { withBrowser } = require('./a11y/check-pages');
const { resizeTest, smokeTest, STATUSES_ID } = require('./sheet-smoke');
const { withWebBuild } = require('./web-build');

// The smoke test opens the seeded id, so the fixture answers under it too.
const BRENNA_ID = '4';
const sheet = { ...brenna, id: BRENNA_ID };
const statusesSheet = {
    ...brenna,
    id: STATUSES_ID,
    conditions: [{ key: 'poisoned', name: 'Poisoned', instances: 1 }],
    exhaustion_level: 2,
};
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

/** Answers the list with Brenna alone, and her sheets by id, so no Rails server is needed. */
function reply(url) {
    if (url.pathname === '/api/v1/characters') {
        return { status: 200, body: { characters: [summary], drafts: [] } };
    }
    if (url.pathname === `/api/v1/characters/${BRENNA_ID}`) return { status: 200, body: sheet };
    if (url.pathname === `/api/v1/characters/${STATUSES_ID}`) {
        return { status: 200, body: statusesSheet };
    }

    return { status: 404, body: { error: { code: 'not_found', message: 'Not found' } } };
}

/**
 * Runs the whole-sheet smoke test on every frontend step, against fixture replies at phone size,
 * then resizes the sheet. `bin/compare-frames 1.9` runs the first against the seeded API.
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
            await resizeTest(tab, origin);
            console.log('Sheet smoke test passed');
        }),
    );
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
