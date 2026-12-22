const assert = require('node:assert/strict');

const { waitForSelector, waitForText } = require('./a11y/check-pages');

/** Finds the sheet's scroller in the page. */
const SCROLLER = `document.querySelector('[data-testid="sheet-scroll"]')`;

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
    await checkPlateFocus(tab);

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

/**
 * Focuses controls on the tall plate and collapses it. Focus must move to the same control on the
 * compact plate and back, or to the sheet for Rest, which only the tall plate has, without the
 * page scrolling.
 */
async function checkPlateFocus(tab) {
    const tall = '[data-testid="sheet-plate-tall"]';
    const compact = '[data-testid="sheet-plate-compact"]';
    const rest = `[...document.querySelectorAll('${tall} [role="button"]')].find((button) => button.textContent === 'Rest')`;
    const cases = [
        ['[aria-label="Back to characters"]', '[aria-label="Back to characters"]'],
        // The tall cutout takes its name from its text, and the compact button has a label.
        ['[data-plate-control="hit-points"]', '[aria-label$="Open the hit point pad"]'],
        ['[aria-label^="Concentrating: Hex"]', '[aria-label^="Concentrating on Hex"]'],
    ];
    const assertFocused = async (selector, message) =>
        assert.ok(await tab.evaluate(`document.activeElement.matches('${selector}')`), message);

    for (const [tallControl, compactControl] of cases) {
        await tab.evaluate(`document.querySelector('${tall} ${tallControl}').focus()`);
        await collapsePlate(tab);
        await assertFocused(`${compact} ${compactControl}`, `Focus must follow ${tallControl}`);
        assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 120);

        await expandPlate(tab);
        await assertFocused(`${tall} ${tallControl}`, `Focus must come back to ${tallControl}`);
    }

    await tab.evaluate(`${rest}.focus()`);
    await collapsePlate(tab);
    await assertFocused('[data-testid="sheet-body"]', 'Focus must stay in the sheet');
    assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 120);
    await expandPlate(tab);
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

/** Scrolls back to the top, failing if the plate stays compact. */
async function expandPlate(tab) {
    await tab.evaluate(`${SCROLLER}.scrollTop = 0`);
    await waitForSelector(tab, '[data-testid="sheet-plate-tall"]');
}

module.exports = { smokeTest, collapsePlate };
