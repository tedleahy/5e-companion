const { writeFileSync } = require('node:fs');

const { clickElement, resize, waitForSelector, withChromiumTab } = require('./chromium');

const tabs = new Map([
    ['play', 'Play'],
    ['stats', 'Stats'],
    ['spells', 'Spells'],
    ['gear', 'Gear'],
    ['character', 'Character'],
]);

/**
 * Captures a sheet tab at each size after the app selects it.
 *
 * @param url - The served character sheet URL.
 * @param tabName - The lower-case name of the tab to select.
 * @param output - The path stem to which each viewport and the PNG extension are appended.
 * @param sizes - Viewport sizes written as width x height, in points, at 2×.
 */
async function shootTab(url, tabName, output, sizes) {
    const label = tabs.get(tabName);
    if (!label) throw new Error(`Unknown sheet tab "${tabName}".`);

    await withChromiumTab(
        async (tab) => {
            const dimensions = sizes.map((size) => size.split('x').map(Number));
            await resize(tab, ...dimensions[0], 2);
            await tab.send('Page.navigate', { url });
            const control = `[role="tab"][data-testid="sheet-tab-${tabName}"]`;
            await waitForSelector(tab, control);
            await clickElement(tab, control);
            await waitForSelector(tab, `${control}[aria-selected="true"]`);
            await waitForSelector(tab, `[role="tabpanel"][aria-label="${label}"]`);
            for (const [index, size] of sizes.entries()) {
                await resize(tab, ...dimensions[index], 2);
                await tab.evaluate('document.fonts.ready.then(() => true)');
                await tab.evaluate(
                    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
                );
                const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
                const file = `${output}-${size}.png`;
                writeFileSync(file, Buffer.from(data, 'base64'));
                console.log(file);
            }
        },
        ['--disable-gpu', '--hide-scrollbars'],
    );
}

if (require.main === module) {
    const [, , url, name, output, ...sizes] = process.argv;
    shootTab(url, name, output, sizes).catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    });
}

module.exports = { shootTab };
