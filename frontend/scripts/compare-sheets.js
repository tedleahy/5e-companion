const { writeFileSync } = require('node:fs');
const path = require('node:path');

const { withBrowser, waitForText } = require('./a11y/check-pages');
const { smokeTest, collapsePlate } = require('./sheet-smoke');
const { withWebBuild } = require('./web-build');

const [output, step, manifest = '../../docs/sheet-build/frames.json'] = process.argv.slice(2);
const frames = require(manifest);

/** Use one release build and the same phone viewport for the smoke test and every pair. */
withWebBuild({ dev: false }, (origin) =>
    withBrowser(async (tab) => {
        const [width, height] = frames[step][0].viewport.split('x').map(Number);
        await tab.send('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: 2,
            mobile: false,
        });
        await tab.send('Emulation.setScrollbarsHidden', { hidden: true });
        await smokeTest(tab, origin);
        console.log('Seeded sheet smoke test passed');
        for (const entry of frames[step]) {
            console.log('Capturing sheet frame', entry.frame);
            await capture(tab, origin, entry);
        }
    }),
);

/**
 * @param tab - Chromium tab reused for all frames.
 * @param origin - The local web export's origin.
 * @param entry.frame - Number used in the comparison page's image filename.
 * @param entry.route - Seeded sheet path, including the optional tab.
 * @param entry.shows - Text identifying the loaded tab or request state.
 * @param entry.state - Optional compact, loading or failed variant of the route.
 */
async function capture(tab, origin, { frame, route, shows, state }) {
    const api = process.env.EXPO_PUBLIC_API_URL;
    if (state === 'loading') await tab.answerApi(api, () => null);
    if (state === 'failed') {
        // Chromium ignores blocked URLs until the Network domain is enabled.
        await tab.send('Network.enable');
        await tab.send('Network.setBlockedURLs', { urls: [api + '/api/*'] });
    }

    await tab.send('Page.navigate', { url: origin + route });
    await waitForText(tab, shows);
    if (state === 'compact') {
        await collapsePlate(tab);
        // Bring the first row back into view without reaching the 16-point expansion threshold.
        await tab.evaluate(`document.querySelector('[data-testid="sheet-scroll"]').scrollTop = 17`);
    }
    await tab.evaluate(
        'document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))',
    );
    const { data } = await tab.send('Page.captureScreenshot');
    writeFileSync(path.join(output, frame + '-app.png'), data, 'base64');

    if (state === 'loading') await tab.send('Fetch.disable');
    if (state === 'failed') await tab.send('Network.setBlockedURLs', { urls: [] });
}
