const assert = require('node:assert/strict');

const { waitForSelector, waitForText } = require('./a11y/check-pages');

/**
 * Exercises list navigation and the full sheet in Chromium, with Brenna at id 4 in the list.
 * @param tab - A phone-sized browser tab, answering the API from fixtures or leaving it to Rails.
 * @param origin - The web app serving the build.
 */
async function smokeTest(tab, origin) {
    await tab.send('Page.navigate', { url: origin });
    await waitForText(tab, 'Brenna Duskhollow');
    await tab.evaluate(`document.querySelector('a[href="/characters/4"]').click()`);
    await waitForText(tab, 'Pact magic');
    assert.equal(await tab.evaluate('location.pathname'), '/characters/4');
    await waitForSelector(tab, '[data-testid="sheet-plate-tall"]');

    // Focus first. Chromium can scroll the sticky tabs back to the top when they gain focus.
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-play"]').focus()`);
    await collapsePlate(tab);
    assert.ok(
        await tab.evaluate(`document.querySelector('[data-testid="sheet-scroll"]').scrollTop > 0`),
    );

    for (const type of ['keyDown', 'keyUp']) {
        await tab.send('Input.dispatchKeyEvent', { type, key: 'ArrowRight', code: 'ArrowRight' });
    }
    await waitForText(tab, 'Saving throws');
    await assertAtTop(tab);

    assert.ok(
        await tab.evaluate(
            `document.activeElement.matches('[data-testid="sheet-tab-stats"][aria-selected="true"]')`,
        ),
        'Stats must stay selected and focused',
    );

    // Keyboard focus can scroll the sticky tab into view and hide a missing reset in the app.
    await collapsePlate(tab);
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-gear"]').click()`);
    await waitForText(tab, 'Prayer book');
    await assertAtTop(tab);

    await tab.evaluate(`document.querySelector('[aria-label="Back to characters"]').click()`);
    await waitForSelector(tab, 'a[href="/characters/4"]');
    assert.equal(await tab.evaluate('location.pathname'), '/');
}

/** Check both the scroll offset and plate after the new panel has painted. */
async function assertAtTop(tab) {
    await tab.evaluate(
        'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
    );
    assert.equal(
        await tab.evaluate(`document.querySelector('[data-testid="sheet-scroll"]').scrollTop`),
        0,
    );
    await waitForSelector(tab, '[data-testid="sheet-plate-tall"]');
}

/** Scrolls real tab content past the snap point, failing if the plate stays tall. */
async function collapsePlate(tab) {
    await tab.evaluate(`document.querySelector('[data-testid="sheet-scroll"]').scrollTop = 120`);
    await waitForSelector(tab, '[data-testid="sheet-plate-compact"]');
}

module.exports = { smokeTest, collapsePlate };
