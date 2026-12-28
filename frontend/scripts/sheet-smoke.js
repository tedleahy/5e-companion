const assert = require('node:assert/strict');
const { setTimeout: sleep } = require('node:timers/promises');

const { waitForSelector, waitForText } = require('./a11y/check-pages');

/** Finds the sheet's scroller in the page. */
const SCROLLER = `document.querySelector('[data-testid="sheet-scroll"]')`;

/**
 * Exercises list navigation and the full sheet in Chromium, with Brenna at id 4 in the list.
 * @param tab - A phone-sized browser tab, answering the API from fixtures or leaving it to Rails.
 * @param origin - The web app serving the build.
 */
async function smokeTest(tab, origin) {
    await openPage(tab, origin);
    await waitForText(tab, 'Brenna Duskhollow');
    await tab.evaluate(`document.querySelector('a[href="/characters/4"]').click()`);
    await waitForText(tab, 'Pact magic');
    assert.equal(await tab.evaluate('location.pathname'), '/characters/4');
    await waitForSelector(tab, '[data-testid="sheet-plate-tall"]');
    await checkPlateFocus(tab);

    // Focus first. Chromium can scroll the sticky tabs back to the top when they gain focus.
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-play"]').focus()`);
    await collapsePlate(tab);
    assert.ok(await tab.evaluate(`${SCROLLER}.scrollTop > 0`));

    await pressKey(tab, 'ArrowRight');
    await waitForText(tab, 'Saving throws');
    await assertAtTop(tab);

    // Stats must stay selected and focused.
    await assertFocus(
        tab,
        `document.activeElement.matches('[data-testid="sheet-tab-stats"][aria-selected="true"]')`,
    );

    // Keyboard focus can scroll the sticky tab into view and hide a missing reset in the app.
    await collapsePlate(tab);
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-gear"]').click()`);
    await waitForText(tab, 'Prayer book');
    await assertAtTop(tab);

    await tab.evaluate(`document.querySelector('[aria-label="Back to characters"]').click()`);
    // The list is still in the page under the sheet, so its links don't show that Back worked.
    await waitUntil(tab, `location.pathname === '/'`, 'Back never returned to the list');
}

/** Opens a page. Empties the last one first, so its text can't pass for the new page's. */
async function openPage(tab, url) {
    await tab.evaluate('document.body?.replaceChildren()');
    await tab.send('Page.navigate', { url });
}

/** Every control on Brenna's compact phone plate, all of which her tall one has too. */
const COMPACT_PLATE_CONTROLS = ['back', 'hit-points', 'armor', 'concentration'];

/**
 * Focuses controls on the tall plate and collapses it. Focus must move to the same control on the
 * compact plate and back, or to the sheet for Rest, which only the tall plate has, without the
 * page scrolling.
 */
async function checkPlateFocus(tab) {
    for (const control of COMPACT_PLATE_CONTROLS) {
        await focusPlateControl(tab, control);
        await collapsePlate(tab);
        await assertPlateControl(tab, control);
        assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 120);

        await expandPlate(tab);
        await assertPlateControl(tab, control);
    }

    await focusPlateControl(tab, 'rest');
    await collapsePlate(tab);
    await assertFocus(tab, `document.activeElement.matches('[data-testid="sheet-body"]')`);
    assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 120);
    await expandPlate(tab);
}

/** Focuses a control on whichever plate is showing, by its `PlateControl` name. */
async function focusPlateControl(tab, control) {
    await tab.evaluate(`document.querySelector('[data-plate-control="${control}"]').focus()`);
}

/** Fails unless focus is on the control with this name on the plate that's showing. */
async function assertPlateControl(tab, control) {
    await assertFocus(tab, `document.activeElement.dataset.plateControl === '${control}'`);
}

/** Check both the scroll offset and plate after the new panel has painted. */
async function assertAtTop(tab) {
    await tab.evaluate(
        'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
    );
    assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 0);
    await waitForSelector(tab, '[data-testid="sheet-plate-tall"]');
}

/** Scrolls real tab content past the snap point, failing if the plate stays tall. */
async function collapsePlate(tab) {
    await tab.evaluate(`${SCROLLER}.scrollTop = 120`);
    await waitForSelector(tab, '[data-testid="sheet-plate-compact"]');
}

/** Scrolls back to the top, failing if the plate stays compact. */
async function expandPlate(tab) {
    await tab.evaluate(`${SCROLLER}.scrollTop = 0`);
    await waitForSelector(tab, '[data-testid="sheet-plate-tall"]');
}

/** Finds a section's column, and what scrolls it, in the page. */
const column = (section) => `document.querySelector('[data-testid="sheet-column-${section}"]')`;

/**
 * Resizes Brenna's sheet across every breakpoint in Chromium. Jest has no layout, scrolling or real
 * focus, so this is what shows that the player keeps their place.
 * @param tab - A browser tab, answering the API from fixtures or leaving it to Rails. It's left at the
 *   last size and a scale of 1.
 * @param origin - The web app serving the build.
 */
async function resizeTest(tab, origin) {
    await checkPlaceKept(tab, origin);
    await checkDesktopResize(tab, origin);
    await checkFocusMoves(tab, origin);
    await checkFocusRingRoom(tab, origin);
}

/** Scrolls and types in Gear, then resizes. Its position, focus and text must all survive. */
async function checkPlaceKept(tab, origin) {
    await openSheet(tab, `${origin}/characters/4?tab=gear`, 820);
    await tab.evaluate(`document.querySelector('[aria-label="Find an item"]').focus()`);
    // Every one of Brenna's items has an "o" or an "e", but few letters match them all.
    await tab.send('Input.insertText', { text: 'e' });
    await scrollTo(tab, column('play'), 200);
    await scrollTo(tab, column('gear'), 150);

    const assertPlace = async (size, gear) => {
        assert.equal(await tab.evaluate(`${gear}.scrollTop`), 150, `Gear must stay put at ${size}`);
        assert.ok(
            await tab.evaluate(
                `document.activeElement.matches('[aria-label="Find an item"]') && document.activeElement.value === 'e'`,
            ),
            `The find field must keep its focus and text at ${size}`,
        );
        await assertSelected(tab, 'gear');
    };

    for (const width of [1180, 1440, 820]) {
        await resize(tab, width);
        await assertPlace(width, column('gear'));
        assert.equal(await tab.evaluate(`${column('play')}.scrollTop`), 200);
    }

    await resize(tab, 390);
    await assertPlace(390, SCROLLER);
    await waitForSelector(tab, '[data-testid="sheet-plate-compact"]');
    assert.equal(
        await tab.evaluate(`getComputedStyle(${column('gear')}).overflow`),
        'visible',
        "A phone's section must not cut off its cards' shadows or its focus rings",
    );

    await resize(tab, 820);
    await assertPlace('820 again', column('gear'));
    assert.equal(await tab.evaluate(`${column('play')}.scrollTop`), 200);
}

/** Switches tabs on a tablet, then resizes a desktop window with all three columns scrolled. */
async function checkDesktopResize(tab, origin) {
    await openSheet(tab, `${origin}/characters/4`, 820);
    await scrollTo(tab, column('play'), 200);
    await scrollTo(tab, column('spells'), 100);
    await showTab(tab, 'gear', 'Prayer book');
    assert.equal(await tab.evaluate(`${column('gear')}.scrollTop`), 0);
    assert.equal(await tab.evaluate(`${column('play')}.scrollTop`), 200);

    await resize(tab, 1440);
    await scrollTo(tab, column('stats'), 300);
    await scrollTo(tab, column('gear'), 100);
    await tab.evaluate(`(() => {
        window.focusedSkill = ${column('stats')}.querySelector('[aria-label^="Stealth"]');
        window.focusedSkill.focus({ preventScroll: true });
    })()`);

    for (const width of [1280, 1920]) {
        await resize(tab, width);
        for (const [section, y] of [
            ['play', 200],
            ['stats', 300],
            ['gear', 100],
        ]) {
            assert.equal(
                await tab.evaluate(`${column(section)}.scrollTop`),
                y,
                `${section} must stay put at ${width}`,
            );
        }
        await assertFocus(tab, 'document.activeElement === window.focusedSkill');
        await assertSelected(tab, 'gear');
    }
}

/** Resizes with focus on something each new layout doesn't have, which must hand it on. */
async function checkFocusMoves(tab, origin) {
    await openSheet(tab, `${origin}/characters/4?tab=stats`, 820);
    await scrollTo(tab, column('stats'), 200);
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-stats"]').focus()`);

    await resize(tab, 1440);
    await assertFocus(
        tab,
        `document.activeElement.matches('h2') && document.activeElement.textContent === 'Stats'`,
    );
    await assertSelected(tab, 'spells');
    assert.equal(await tab.evaluate(`${column('stats')}.scrollTop`), 200);

    await resize(tab, 1180);
    await assertFocus(tab, `document.activeElement.matches('[data-testid="sheet-tab-stats"]')`);
    await assertSelected(tab, 'stats');
    assert.equal(await tab.evaluate(`${column('stats')}.scrollTop`), 200);

    // Play has no place on a phone that's showing Stats.
    await tab.evaluate(`${column('play')}.querySelector('[role="button"]').focus()`);
    await resize(tab, 390);
    await assertFocus(tab, `document.activeElement.matches('[data-testid="sheet-tab-stats"]')`);
    assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 200);

    await checkPlateFocusKept(tab, origin);
    await checkSpellsFocusHandedOn(tab, origin);
    await checkStatusFocusKept(tab, origin);
    await checkCastingFocusKept(tab, origin);
}

/** Every control on Brenna's wide plate, all of which the tall phone plate has too. */
const PLATE_CONTROLS = [
    'back',
    'hit-points',
    'armor',
    'initiative',
    'speed',
    'fourth-stat',
    'concentration',
    'status',
    'condition',
    'rest',
    'menu',
];

/** Changes the plate by width, then by height, with focus on it. Focus must stay on the control. */
async function checkPlateFocusKept(tab, origin) {
    await openSheet(tab, `${origin}/characters/4`, 820);
    for (const control of PLATE_CONTROLS) {
        await focusPlateControl(tab, control);
        for (const width of [390, 820]) {
            await resize(tab, width);
            await assertPlateControl(tab, control);
        }
    }

    // Under 480 points tall, the wide plate becomes one row with a different concentration mark.
    // Only the height changes, so the layout for the width stays the same.
    await focusPlateControl(tab, 'concentration');
    for (const height of [400, 600]) {
        await resize(tab, 820, height);
        await assertPlateControl(tab, 'concentration');
    }
}

/** Refreshes Brenna without her spells, with focus on her Spells tab. The tab that opens gets it. */
async function checkSpellsFocusHandedOn(tab, origin) {
    for (const [width, section, scroller] of [
        [390, 'play', SCROLLER],
        [820, 'stats', column('play')],
        [1440, 'gear', column('play')],
    ]) {
        await openSheet(tab, `${origin}/characters/4?tab=spells`, width);
        await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-spells"]').focus()`);
        await scrollTo(tab, scroller, 40);
        await changeSheet(tab, { spellcasting: [], spells: [] });
        await waitForSelector(tab, `[data-testid="sheet-tab-${section}"][aria-selected="true"]`);
        await assertFocus(
            tab,
            `document.activeElement.matches('[data-testid="sheet-tab-${section}"]')`,
        );
        assert.equal(await tab.evaluate(`${scroller}.scrollTop`), 40);
    }
}

/**
 * Changes fields of Brenna's sheet on screen. The app only fetches a sheet again when it's opened, so
 * this puts the answer in its query client, which React's tree leads to.
 */
async function changeSheet(tab, changes) {
    await tab.evaluate(`(() => {
        const root = document.getElementById('root');
        const pending = [root[Object.keys(root).find((key) => key.startsWith('__reactContainer'))]];
        let client;
        while (!client) {
            const fiber = pending.pop();
            if (!fiber) throw new Error('No query client in the page');
            const candidate = fiber.memoizedProps?.client;
            if (candidate?.setQueryData) client = candidate;
            pending.push(...[fiber.sibling, fiber.child].filter(Boolean));
        }
        const key = ['characters', 'sheet', '4'];
        if (!client.getQueryData(key)) throw new Error('No sheet for Brenna in the query client');
        client.setQueryData(key, (sheet) => ({ ...sheet, ...${JSON.stringify(changes)} }));
    })()`);
}

/** Changes the plate with focus on the second of two bad marks, which a compact plate draws as one. */
async function checkStatusFocusKept(tab, origin) {
    const exhaustion = `document.activeElement.matches('[aria-label="Exhaustion 2, open status"]')`;
    await openSheet(tab, `${origin}/characters/4`, 820);
    await changeSheet(tab, {
        conditions: [{ key: 'poisoned', name: 'Poisoned', instances: 1 }],
        exhaustion_level: 2,
    });
    await waitForSelector(tab, '[aria-label="Exhaustion 2, open status"]');
    await tab.evaluate(
        `document.querySelector('[aria-label="Exhaustion 2, open status"]').focus()`,
    );

    for (const width of [390, 820]) {
        await resize(tab, width);
        await assertFocus(tab, exhaustion);
    }

    await resize(tab, 820, 400);
    await assertFocus(tab, `document.activeElement.matches('[aria-label^="Poisoned +1."]')`);
}

/** Focuses Brenna's pact slots as her casting cards pair up and part. The control must stay put. */
async function checkCastingFocusKept(tab, origin) {
    await openSheet(tab, `${origin}/characters/4?tab=spells`, 1023);
    await tab.evaluate(`document.querySelector('[aria-label="Two slots"]').focus()`);
    await tab.evaluate('void (window.focusedUses = document.activeElement)');

    for (const [width, direction] of [
        [1024, 'row'],
        [1023, 'column'],
    ]) {
        await resize(tab, width);
        assert.equal(
            await tab.evaluate(
                `getComputedStyle(document.querySelector('[data-testid="casting-cards"]')).flexDirection`,
            ),
            direction,
        );
        await assertFocus(
            tab,
            `document.activeElement.matches('[aria-label="Two slots"]') && document.activeElement === window.focusedUses`,
        );
    }
}

/** Steps through Play's column with Tab, and back, with room for a ring around each control. */
async function checkFocusRingRoom(tab, origin) {
    await openSheet(tab, `${origin}/characters/4`, 820);
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-spells"]').focus()`);

    for (const modifiers of [0, SHIFT]) {
        let checked = 0;
        for (let press = 0; press < 60; press += 1) {
            await pressKey(tab, 'Tab', modifiers);
            const room = await tab.evaluate(`(() => {
                const column = ${column('play')};
                const focused = document.activeElement;
                if (focused === column || !column.contains(focused)) return null;
                const inner = focused.getBoundingClientRect();
                const outer = column.getBoundingClientRect();
                return Math.min(inner.top - outer.top, outer.bottom - inner.bottom);
            })()`);
            if (room === null) {
                if (checked > 0) break;
                continue;
            }
            checked += 1;
            assert.ok(room >= RING_ROOM, `A focused control in Play had ${room} points of room`);
        }
        assert.ok(checked > 5, 'Tab must reach the controls in Play');
    }
}

/** What a focus ring needs outside its control, in points: a gap of 3 and a line of 2. */
const RING_ROOM = 5;

/** DevTools' bit for the Shift key. */
const SHIFT = 8;

/** Opens a sheet in a window short enough for every section to scroll. */
async function openSheet(tab, url, width) {
    await setSize(tab, width);
    await openPage(tab, url);
    await waitForText(tab, 'Brenna Duskhollow');
}

/**
 * Shows one of an open sheet's tabs, pressing it with the mouse unless it's already selected.
 *
 * @param tab - The browser tab.
 * @param section - The sheet tab's key, such as `gear`.
 * @param shows - Text to wait for in that tab's own section, since Play can show the same text.
 */
async function showTab(tab, section, shows) {
    const selector = `[data-testid="sheet-tab-${section}"]`;
    await waitUntil(
        tab,
        `Boolean(document.querySelector('${selector}'))`,
        `The ${section} tab never appeared`,
    );
    const selected = `document.querySelector('${selector}[aria-selected="true"]')`;
    if (!(await tab.evaluate(`Boolean(${selected})`))) {
        const { x, y } = await tab.evaluate(`(() => {
            const box = document.querySelector('${selector}').getBoundingClientRect();
            return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        })()`);
        for (const type of ['mousePressed', 'mouseReleased']) {
            await tab.send('Input.dispatchMouseEvent', {
                type,
                x,
                y,
                button: 'left',
                clickCount: 1,
            });
        }
    }

    await waitUntil(
        tab,
        `(() => {
            const panel = document.getElementById(${selected}?.getAttribute('aria-controls'));
            return panel?.innerText.includes(${JSON.stringify(shows)});
        })()`,
        `"${shows}" never appeared in the ${section} tab`,
    );
}

/** Scrolls Stats to Skills with the mouse wheel, failing if Play moves too. */
async function scrollToSkills(tab) {
    const stats = column('stats');
    const skills = `[...${stats}.querySelectorAll('h2')].find((one) => one.textContent === 'Skills')`;
    const { x, y, deltaY, end } = await tab.evaluate(`(() => {
        const box = ${stats}.getBoundingClientRect();
        // Leaves the top of the Skills block and a little of the gap above it in view.
        const deltaY = ${skills}.getBoundingClientRect().top - box.top - 32;
        return {
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
            deltaY,
            end: Math.min(deltaY, ${stats}.scrollHeight - ${stats}.clientHeight),
        };
    })()`);
    await tab.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });

    // The browser animates the wheel, and Stats can end before Skills gets to the top.
    await waitUntil(
        tab,
        `(() => {
            const heading = ${skills}.getBoundingClientRect();
            const panel = ${stats}.getBoundingClientRect();
            return (
                Math.abs(${stats}.scrollTop - ${end}) <= 1 &&
                heading.top >= panel.top &&
                heading.bottom <= panel.bottom
            );
        })()`,
        'Stats never scrolled to Skills',
    );
    assert.equal(await tab.evaluate(`${column('play')}.scrollTop`), 0, 'Play must stay at the top');
}

/** Waits up to 10 seconds for `expression` to be true in the page, then throws `message`. */
async function waitUntil(tab, expression, message) {
    const deadline = Date.now() + 10000;
    const check = () =>
        tab.evaluate(expression).catch((error) => {
            // Chromium can still be replacing the document just after `openPage`.
            if (error.message !== 'Runtime.evaluate: Inspected target navigated or closed')
                throw error;
        });
    while (!(await check())) {
        if (Date.now() > deadline) throw new Error(message);
        await sleep(50);
    }
}

/** Resizes the open page, and gives the sheet time to settle. */
async function resize(tab, width, height) {
    await setSize(tab, width, height);
    // React Native Web reports the end of a scroll 100 ms late, which mustn't undo anything.
    await tab.evaluate('new Promise((resolve) => setTimeout(resolve, 200))');
}

async function setSize(tab, width, height = 600) {
    await tab.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
    });
}

/** Scrolls an element without waiting for the end of the scroll to be reported. */
async function scrollTo(tab, element, y) {
    await tab.evaluate(`(async () => {
        ${element}.scrollTop = ${y};
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    })()`);
    assert.equal(await tab.evaluate(`${element}.scrollTop`), y);
}

/** The key codes DevTools needs to act on each key the tests press. */
const KEY_CODES = { Tab: 9, ArrowRight: 39 };

/** Presses and releases a key in `KEY_CODES`, with modifiers such as `SHIFT` held down. */
async function pressKey(tab, key, modifiers = 0) {
    assert.ok(key in KEY_CODES, `${key} needs a code in KEY_CODES`);
    for (const type of ['rawKeyDown', 'keyUp']) {
        await tab.send('Input.dispatchKeyEvent', {
            type,
            key,
            code: key,
            windowsVirtualKeyCode: KEY_CODES[key],
            modifiers,
        });
    }
}

/** Fails, naming what has focus instead, unless `expression` is true in the page. */
async function assertFocus(tab, expression) {
    const focused = await tab.evaluate('document.activeElement.outerHTML.slice(0, 200)');
    assert.ok(await tab.evaluate(expression), `Focus was on ${focused}`);
}

async function assertSelected(tab, section) {
    assert.equal(
        await tab.evaluate(
            `document.querySelector('[role="tab"][aria-selected="true"]').dataset.testid`,
        ),
        `sheet-tab-${section}`,
    );
}

module.exports = { smokeTest, resizeTest, openPage, showTab, scrollToSkills, collapsePlate };
