const assert = require('node:assert/strict');

const { assertFocus, openPage, pressKey, setSize, SHIFT, waitUntil } = require('./sheet-smoke');

const LIBRARY = '/component-library?section=';

/** A button in the page, by its whole label. */
const button = (label) =>
    `[...document.querySelectorAll('[role="button"]')].find((one) => one.textContent === '${label}')`;
const DIALOG = `document.querySelector('dialog')`;
const PANEL = `document.querySelector('[role="dialog"]')`;

/**
 * Opens and closes the component library's bottom sheet and side panel in Chromium. The browser does
 * much of the work of both, such as making the page behind inert, and Jest has no browser.
 *
 * @param tab - The browser tab, which is left on the component library at a desktop size.
 * @param origin - The web app serving a development build, since others leave the library out.
 */
async function overlayTest(tab, origin) {
    await checkBottomSheet(tab, origin);
    await checkSidePanel(tab, origin);
}

async function checkBottomSheet(tab, origin) {
    const opener = button('Open short sheet');
    const noteInput = `document.querySelector('[aria-label="Quick note"]')`;
    const open = async () => {
        await press(tab, 'Open short sheet');
        await waitUntil(tab, `${DIALOG}?.matches(':modal')`, 'The sheet never opened');
    };
    const assertClosed = async (how) => {
        await waitUntil(tab, `!${DIALOG}`, `${how} never closed the sheet`);
        await assertFocus(tab, `document.activeElement === ${opener}`);
    };

    await setSize(tab, 390, 812);
    await openPage(tab, `${origin}${LIBRARY}BottomSheet`);
    await waitUntil(tab, `Boolean(${opener})`, 'The sheet examples never showed');
    await open();
    await assertFocus(tab, `document.activeElement.matches('[aria-label="Quick note"]')`);

    // Only the theme scrim dims the page; the browser's default ::backdrop must stay unpainted.
    assert.equal(
        await tab.evaluate(`getComputedStyle(${DIALOG}, '::backdrop').backgroundColor`),
        'rgba(0, 0, 0, 0)',
        'Dialog ::backdrop must not paint a second dim layer',
    );

    await tab.evaluate(`${opener}.focus()`);
    await assertFocus(tab, `${DIALOG}.contains(document.activeElement)`);

    // Between the last control and the first, Tab visits the browser's own, which leaves the body.
    for (const modifiers of [0, SHIFT]) {
        for (let count = 0; count < 5; count += 1) {
            await pressKey(tab, 'Tab', modifiers);
            await assertFocus(
                tab,
                `document.activeElement === document.body || ${DIALOG}.contains(document.activeElement)`,
            );
        }
    }

    await pressKey(tab, 'Escape');
    await assertClosed('Escape');

    // A tap on the sheet or a cross-edge drag either way leaves it open and keeps the draft.
    await open();
    await tab.send('Input.insertText', { text: 'Keep me' });
    await clickAt(tab, `document.querySelector('[data-testid="bottom-sheet"]')`, 5);
    assert.ok(await tab.evaluate(`Boolean(${DIALOG})`), 'A tap on the sheet must leave it open');
    await dragBetween(tab, { element: noteInput }, { element: DIALOG, fromTop: 5 });
    assert.ok(await tab.evaluate(`Boolean(${DIALOG})`), 'Dragging to the scrim must leave it open');
    assert.equal(
        await tab.evaluate(`${noteInput}.value`),
        'Keep me',
        'Dragging to the scrim must preserve the draft',
    );
    await dragBetween(tab, { element: DIALOG, fromTop: 5 }, { element: noteInput });
    assert.ok(
        await tab.evaluate(`Boolean(${DIALOG})`),
        'Dragging from the scrim onto the sheet must leave it open',
    );
    assert.equal(
        await tab.evaluate(`${noteInput}.value`),
        'Keep me',
        'Dragging from the scrim onto the sheet must preserve the draft',
    );
    await clickAt(tab, DIALOG, 5);
    await assertClosed('The scrim');

    // Focus drops to the page when the input goes; Escape still works and Tab still reaches Close.
    await open();
    await tab.evaluate('document.activeElement.remove()');
    await pressKey(tab, 'Escape');
    await assertClosed('Escape, once the focused control had gone,');

    await open();
    await tab.evaluate('document.activeElement.remove()');
    await pressKey(tab, 'Tab');
    await assertFocus(
        tab,
        `document.activeElement === ${DIALOG}.querySelector('[aria-label="Close"]')`,
    );
    await pressKey(tab, 'Escape');
    await assertClosed('Escape after Tabbing to Close');
}

async function checkSidePanel(tab, origin) {
    const closeFocused = (title) =>
        `document.activeElement.matches('[aria-label="Close ${title}"]')`;
    const covered = button('Covered taps: 0');

    await setSize(tab, 1440, 900);
    await openPage(tab, `${origin}${LIBRARY}SidePanel`);
    await waitUntil(tab, `Boolean(${covered})`, 'The panel examples never showed');
    await press(tab, 'Open short panel');
    await waitUntil(tab, closeFocused('hit points'), 'The panel never took focus');

    await tab.evaluate(`${covered}.focus()`);
    await assertFocus(tab, closeFocused('hit points'));

    await press(tab, 'Neighbor taps: 0');
    await waitUntil(tab, `Boolean(${button('Neighbor taps: 1')})`, 'The next column did nothing');
    assert.ok(await tab.evaluate(`Boolean(${PANEL})`), 'Using the next column must not close it');

    // Escape only closes the panel while focus is inside it.
    await pressKey(tab, 'Escape');
    assert.ok(
        await tab.evaluate(`Boolean(${PANEL})`),
        'Escape with focus on the neighbor must leave the panel open',
    );
    await assertFocus(tab, `document.activeElement === ${button('Neighbor taps: 1')}`);

    await press(tab, 'Open panel with footer');
    await waitUntil(tab, closeFocused('rest'), 'The second panel never took focus');
    for (const close of [
        () => pressKey(tab, 'Escape'),
        async () => {
            await press(tab, 'Open panel with footer');
            await waitUntil(tab, closeFocused('rest'), 'The panel never opened again');
            await press(tab, 'Take a short rest');
        },
    ]) {
        await close();
        await waitUntil(tab, `!${PANEL}`, 'The panel never closed');
        await assertFocus(tab, `document.activeElement === ${button('Open panel with footer')}`);
    }

    await tab.evaluate(`${covered}.focus()`);
    await assertFocus(tab, `document.activeElement === ${covered}`);
}

/** Presses a button from the keyboard. */
async function press(tab, label) {
    await tab.evaluate(`${button(label)}.focus()`);
    await pressKey(tab, 'Enter');
}

/** Clicks the middle of an element, `fromTop` points down it. */
async function clickAt(tab, element, fromTop) {
    const { x, y } = await tab.evaluate(`(() => {
        const box = ${element}.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + ${fromTop} };
    })()`);
    for (const type of ['mousePressed', 'mouseReleased']) {
        await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
}

/** Presses at `start` (center, or `fromTop` points down), drags to `end`, and releases. */
async function dragBetween(tab, start, end) {
    const point = ({ element, fromTop }) =>
        `(() => {
            const box = ${element}.getBoundingClientRect();
            return { x: box.x + box.width / 2, y: ${fromTop == null ? 'box.y + box.height / 2' : `box.y + ${fromTop}`} };
        })()`;
    const { from, to } = await tab.evaluate(`({ from: ${point(start)}, to: ${point(end)} })`);
    await tab.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: from.x,
        y: from.y,
        button: 'left',
        clickCount: 1,
    });
    await tab.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: to.x,
        y: to.y,
        button: 'left',
        buttons: 1,
    });
    await tab.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: to.x,
        y: to.y,
        button: 'left',
        clickCount: 1,
    });
}

module.exports = { overlayTest };
