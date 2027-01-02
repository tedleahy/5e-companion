const assert = require('node:assert/strict');

const { resources } = require('../../contracts/character-sheet/brenna.json');
const {
    assertFocus,
    changeSheet,
    clickAt,
    openPage,
    pressKey,
    setSize,
    SHIFT,
    showTab,
    waitUntil,
} = require('./sheet-smoke');

const LIBRARY = '/component-library?section=';

/** A button in the page, by its whole label. */
const button = (label) =>
    `[...document.querySelectorAll('[role="button"]')].find((one) => one.textContent === '${label}')`;
const DIALOG = `document.querySelector('dialog')`;
const PANEL = `document.querySelector('[role="dialog"]')`;

/**
 * Opens and closes the component library's bottom sheet and side panel in Chromium, then the pads on
 * its example sheet and the real money pad on Brenna's. The browser does much of the work, such as
 * making the page behind inert, and Jest has no browser.
 *
 * @param tab - The browser tab, which is left on the component library at a desktop size.
 * @param origin - The web app serving a development build, since others leave the library out. Its API
 *   must serve Brenna's sheet under the id 4, and refuse changes.
 */
async function overlayTest(tab, origin) {
    await checkBottomSheet(tab, origin);
    await checkSidePanel(tab, origin);
    await checkPanelPlace(tab, origin);
    await checkResizeKept(tab, origin);
    await checkFocusReturned(tab, origin);
    await checkNested(tab, origin);
    await checkShortPush(tab, origin);
    await checkMoney(tab, origin);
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
    await clickAt(
        tab,
        await pointOn(tab, `document.querySelector('[data-testid="bottom-sheet"]')`, 5),
    );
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
    await clickAt(tab, await pointOn(tab, DIALOG, 5));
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

    // The demo's own row is wider than the real sheet's ever is.
    const lastColumn = `document.querySelector('[data-testid="side-panel-covered-column"]')`;
    await setSize(tab, 1920, 900);
    await press(tab, 'Open short panel');
    await waitUntil(
        tab,
        `Math.abs(${PANEL}.getBoundingClientRect().left - (${lastColumn}.getBoundingClientRect().left - 8)) <= 1`,
        'The panel must start in the gap before the last column at 1920',
    );
}

/** The sheet, push or panel on top, leaving out one that another covers. */
const TOP = `[...document.querySelectorAll('dialog, [role="dialog"]')].findLast((one) => !one.inert)`;
const field = (label) => `document.querySelector('[aria-label="${label}"]')`;
const plateControl = (name) => `document.querySelector('[data-plate-control="${name}"]')`;
const plateStatus = (name) => `document.querySelector('[data-plate-status="${name}"]')`;
const column = (section) => `document.querySelector('[data-testid="sheet-column-${section}"]')`;

async function openExampleSheet(tab, origin, width, height = 900) {
    await setSize(tab, width, height);
    await openPage(tab, `${origin}${LIBRARY}SheetSurface:live`);
    await waitUntil(tab, `Boolean(${plateControl('hit-points')})`, 'The sheet never showed');
}

/** Presses a control on the plate from the keyboard, and waits for what it opens to take focus. */
async function openFrom(tab, control, title) {
    await tab.evaluate(`${control}.focus()`);
    await pressKey(tab, 'Enter');
    await assertOpen(tab, title, `${control} opened`);
    await waitUntil(tab, `${TOP}.contains(document.activeElement)`, `${title} never took focus`);
    assert.equal(await tab.evaluate(`${control}.getAttribute('aria-expanded')`), 'true');
}

async function assertOpen(tab, title, when) {
    await waitUntil(
        tab,
        `${TOP}?.getAttribute('aria-label') === '${title}'`,
        `${title} must be on top when ${when}`,
    );
}

/** Resizes with a surface open, and waits for the right container to have it and to take focus. */
async function resizeOpen(tab, title, width, height = 900) {
    await setSize(tab, width, height);
    await waitUntil(
        tab,
        `Boolean(document.querySelector('dialog')) === ${width < 720}`,
        `The container never changed at ${width}`,
    );
    await assertOpen(tab, title, `${width} wide`);
    await waitUntil(tab, `${TOP}.contains(document.activeElement)`, `No focus at ${width}`);
}

async function closeWithEscape(tab) {
    await pressKey(tab, 'Escape');
    await waitUntil(tab, `!${TOP}`, 'Escape never closed it');
}

/** The panel must cover the last real column and nothing else, and everything else must still work. */
async function checkPanelPlace(tab, origin) {
    for (const width of [720, 820, 1024, 1280, 1440, 1920]) {
        const desktop = width >= 1280;
        await openExampleSheet(tab, origin, width);
        await openFrom(tab, plateControl('rest'), 'Rest');
        const above = `document.querySelector('[data-testid="${desktop ? 'sheet-plate-slot' : 'sheet-header'}"]')`;
        // The browser reports the header's height just after drawing it, and this can open Rest first.
        await waitUntil(
            tab,
            `${TOP}.getBoundingClientRect().top - ${above}.getBoundingClientRect().bottom === ${desktop ? 0 : 5}`,
            `At ${width} it must start from the ${desktop ? 'plate' : 'strip'}`,
        );

        const place = await tab.evaluate(`(() => {
            const box = (element) => element.getBoundingClientRect();
            const last = document.querySelector('[role="tabpanel"]');
            const panel = box(${TOP});
            return {
                left: panel.left - (box(last.previousElementSibling).right + box(last).left) / 2,
                right: innerWidth - panel.right,
                bottom: innerHeight - panel.bottom,
                contents: box(document.querySelector('[data-testid="surface-footer"]')).right - panel.left,
            };
        })()`);
        assert.ok(Math.abs(place.left) <= 1, `At ${width} it starts ${place.left} from the gap`);
        assert.deepEqual(
            [place.right, place.bottom],
            [0, 0],
            `At ${width} it must reach the window's edges`,
        );
        if (width >= 1440) assert.equal(place.contents, 484, `Its contents at ${width}`);

        // One control in each column, and a tab.
        const takesFocus = (element) =>
            tab.evaluate(`(() => {
                const element = ${element};
                element.focus({ preventScroll: true });
                return document.activeElement === element;
            })()`);
        const controlIn = (section) =>
            `${section}.querySelector('input, [role="button"][tabindex="0"], button')`;
        const last = `document.querySelector('[role="tabpanel"]')`;
        assert.equal(await takesFocus(controlIn(last)), false, `The covered column at ${width}`);
        assert.equal(await takesFocus(`document.querySelector('[role="tab"]')`), !desktop);
        const usable = desktop ? ['play', 'stats'] : ['play'];
        for (const section of usable) {
            const takes = await takesFocus(controlIn(column(section)));
            assert.equal(takes, true, `${section} at ${width}`);
        }

        if (width !== 820 && width !== 1440) continue;
        await tab.evaluate(
            `addEventListener('click', ({ target }) => (window.tapped = target), true)`,
        );
        await touch(tab, controlIn(last));
        await waitUntil(tab, `${TOP}.contains(window.tapped)`, 'A tap missed the panel');
        await touch(tab, last, 200);
        assert.equal(await tab.evaluate(`${last}.scrollTop`), 0, 'The covered column scrolled');
        for (const section of usable) {
            await touch(tab, column(section), 200);
            await waitUntil(tab, `${column(section)}.scrollTop > 100`, `${section} never scrolled`);
        }
        await assertOpen(tab, 'Rest', 'the other columns are in use');
    }
}

/** Resizes across every layout with a pad open. Nothing in the pad or the sheet may be lost. */
async function checkResizeKept(tab, origin) {
    await openExampleSheet(tab, origin, 820, 500);
    await showTab(tab, 'gear', 'Bedroll');
    await tab.evaluate(`${field('Find an item')}.focus()`);
    await tab.send('Input.insertText', { text: 'e' });
    await tab.evaluate(`${column('play')}.scrollTop = 200; ${column('gear')}.scrollTop = 150`);
    await openFrom(tab, plateControl('hit-points'), 'Hit points');
    await tab.evaluate(`${field('Damage amount')}.focus()`);
    await tab.send('Input.insertText', { text: '7' });

    for (const width of [1024, 1280, 820, 390, 1280, 390, 820]) {
        await resizeOpen(tab, 'Hit points', width, 500);
        assert.ok(await tab.evaluate(`Boolean(${button('Apply 7 damage')})`), `Amount at ${width}`);
    }

    // Another control replaces the panel, and a tab closes it without giving up focus.
    await openFrom(tab, plateControl('rest'), 'Rest');
    assert.equal(
        await tab.evaluate(`${plateControl('hit-points')}.getAttribute('aria-expanded')`),
        'false',
    );
    await closeWithEscape(tab);
    await assertFocus(tab, `document.activeElement === ${plateControl('rest')}`);
    assert.deepEqual(
        await tab.evaluate(
            `[${field('Find an item')}.value, ${column('play')}.scrollTop, ${column('gear')}.scrollTop]`,
        ),
        ['e', 200, 150],
        'The search and both columns must be as they were',
    );

    await openFrom(tab, plateControl('rest'), 'Rest');
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-stats"]').focus()`);
    await pressKey(tab, 'Enter');
    await waitUntil(tab, `!${TOP} && Boolean(${column('stats')})`, 'A tab never closed the panel');
    await assertFocus(tab, `document.activeElement.matches('[data-testid="sheet-tab-stats"]')`);

    // An unsaved note, and Stats, whose column goes in narrower windows.
    await openExampleSheet(tab, origin, 1440, 500);
    await showTab(tab, 'character', 'Notes');
    const note = `${column('character')}.querySelector('textarea')`;
    await tab.evaluate(`${note}.focus()`);
    await tab.send('Input.insertText', { text: 'Draft ' });
    await tab.evaluate(`${column('stats')}.scrollTop = 150`);
    await openFrom(tab, plateControl('hit-points'), 'Hit points');
    for (const width of [820, 390, 1440]) await resizeOpen(tab, 'Hit points', width, 500);
    await closeWithEscape(tab);
    assert.ok(await tab.evaluate(`${note}.value.includes('Draft ')`), 'The note was lost');
    await waitUntil(tab, `${column('stats')}.scrollTop === 150`, 'Stats lost its place');
}

/** Closing must focus the control that opened it, or what stands in for it now. */
async function checkFocusReturned(tab, origin) {
    for (const [from, to, control, title, returnsTo] of [
        // The wide plate's mark, on the phone's tall plate, and the other way.
        [820, 390, plateStatus('inspiration'), 'Status', plateStatus('inspiration')],
        [390, 820, plateControl('rest'), 'Rest', plateControl('rest')],
        [390, 390, plateControl('hit-points'), 'Hit points', plateControl('hit-points')],
    ]) {
        await openExampleSheet(tab, origin, from);
        await openFrom(tab, control, title);
        await resizeOpen(tab, title, to);
        await closeWithEscape(tab);
        await assertFocus(tab, `document.activeElement === ${returnsTo}`);
    }

    // Spending inspiration takes its mark away while Status is open.
    for (const width of [390, 820]) {
        await setSize(tab, width, 900);
        await openPage(tab, `${origin}/characters/4`);
        await waitUntil(tab, `Boolean(${plateStatus('inspiration')})`, 'The mark never showed');
        await openFrom(tab, plateStatus('inspiration'), 'Status');
        await changeSheet(tab, { inspiration: false });
        await waitUntil(tab, `!${plateStatus('inspiration')}`, 'The mark never went');
        await closeWithEscape(tab);
        await assertFocus(tab, `document.activeElement === ${plateControl('condition')}`);
    }

    // A control replaces even a pad on a pad. Another for the same surface opens it afresh, and focus
    // goes in again.
    await openExampleSheet(tab, origin, 820);
    await openFrom(tab, plateControl('rest'), 'Rest');
    await chooseDice(tab);
    await press(tab, 'I rolled');
    await assertOpen(tab, 'Spend hit dice', 'opened from Rest');
    await openFrom(tab, plateControl('condition'), 'Status');
    await openFrom(tab, plateStatus('inspiration'), 'Status');

    // A compact plate's one mark is her spell, so its plus stands for the mark that opened Status.
    await resizeOpen(tab, 'Status', 844, 390);
    await waitUntil(
        tab,
        `!${plateStatus('inspiration')} && ${plateControl('condition')}.ariaExpanded === 'true'`,
        'The compact plate must ring its plus',
    );
    await closeWithEscape(tab);
    await assertFocus(tab, `document.activeElement === ${plateControl('condition')}`);
}

/** A push has to fit the character's name beside its switch, or put the switch underneath. */
async function checkShortPush(tab, origin) {
    for (const width of [320, 360, 650]) {
        await openExampleSheet(tab, origin, width, 450);
        await openFrom(tab, plateControl('rest'), 'Rest');
        const lines = await tab.evaluate(`(() => {
            const header = document.querySelector('[data-testid="surface-header"]');
            const name = document.createRange();
            name.selectNodeContents(
                [...header.querySelectorAll('div')].findLast(
                    (one) => one.textContent === 'Brenna Duskhollow',
                ),
            );
            return name.getClientRects().length;
        })()`);
        assert.equal(lines, 1, `The name must stay on one line at ${width}`);
    }
}

/** Chooses some of Brenna's hit dice in Rest. The fake API previews two, which is enough to roll any. */
async function chooseDice(tab, dice = 2) {
    for (let count = 0; count < dice; count += 1) {
        await tab.evaluate(`${field('One more')}.focus()`);
        await pressKey(tab, 'Enter');
    }
    const roll = button(`Roll ${dice}d8 + ${2 * dice}`);
    await waitUntil(tab, `Boolean(${roll})`, 'The dice never offered a roll');
}

/** A pad opened from a pad closes first, and leaves the one under it as it was. */
async function checkNested(tab, origin) {
    const ROLL = 'Spend hit dice';
    const change = field('Change 2d8 + 4, rolled 5 and 6');
    for (const width of [390, 820]) {
        // Short enough for Rest to scroll.
        await openExampleSheet(tab, origin, width, 500);
        await openFrom(tab, plateControl('rest'), 'Rest');
        await chooseDice(tab);
        await press(tab, 'I rolled');
        await assertOpen(tab, ROLL, `opened from Rest at ${width}`);
        await assertFocus(tab, `${TOP}.contains(document.activeElement)`);

        // What's entered in it stays through a resize, and closing it gives focus back.
        await press(tab, '5');
        for (const other of [width === 390 ? 820 : 390, width]) {
            await resizeOpen(tab, ROLL, other, 500);
            assert.ok(
                await tab.evaluate(`${TOP}.innerText.includes('5 + ? + 4')`),
                `The first die was lost at ${other}`,
            );
        }
        await pressKey(tab, 'Escape');
        await assertOpen(tab, 'Rest', 'Escape closes the roll');
        await assertFocus(tab, `document.activeElement === ${button('I rolled')}`);

        const body = `document.querySelector('[data-testid="surface-body"]')`;
        // From the button's own focus, because giving it back would otherwise scroll there.
        await tab.evaluate(`${button('I rolled')}.focus(); ${body}.scrollTop += 10`);
        const place = await tab.evaluate(`${body}.scrollTop`);
        assert.ok(place >= 10, `Rest must scroll at ${width}, to have a place to lose`);
        await pressKey(tab, 'Enter');
        await assertOpen(tab, ROLL, `opened again at ${width}`);
        await pressKey(tab, 'Escape');
        await assertOpen(tab, 'Rest', 'Escape closes the roll again');
        await assertFocus(tab, `document.activeElement === ${button('I rolled')}`);
        assert.equal(await tab.evaluate(`${body}.scrollTop`), place, 'Rest must stay where it was');

        // Accepting it puts Change where the button was.
        await press(tab, 'I rolled');
        await assertOpen(tab, ROLL, `opened to accept at ${width}`);
        await press(tab, '5');
        await press(tab, '6');
        await press(tab, 'Use this roll');
        await assertOpen(tab, 'Rest', 'the roll is accepted');
        await assertFocus(tab, `document.activeElement === ${change}`);
        for (const other of [width === 390 ? 820 : 390, width]) {
            await resizeOpen(tab, 'Rest', other, 500);
            assert.ok(await tab.evaluate(`Boolean(${change})`), `The roll was lost at ${other}`);
        }
        await closeWithEscape(tab);
        await assertFocus(tab, `document.activeElement === ${plateControl('rest')}`);
    }

    // Five dice are one total. On a phone its field goes, and focus has to stay in the roll.
    await setSize(tab, 820, 900);
    await openPage(tab, `${origin}/characters/4`);
    await waitUntil(tab, `Boolean(${plateControl('rest')})`, 'The sheet never showed');
    await changeSheet(tab, {
        resources: resources.map((one) => (one.kind === 'hit_dice' ? { ...one, current: 5 } : one)),
    });
    await openFrom(tab, plateControl('rest'), 'Rest');
    await chooseDice(tab, 5);
    await press(tab, 'I rolled');
    await assertOpen(tab, ROLL, 'opened for five dice');
    await tab.evaluate(`${field('Total of 5d8')}.focus()`);
    await tab.send('Input.insertText', { text: '27' });
    await resizeOpen(tab, ROLL, 390);
    assert.ok(
        await tab.evaluate(`${TOP}.innerText.includes('27 + 10 = 37')`),
        'The total was lost',
    );
    await assertFocus(tab, `document.activeElement.textContent === '1'`);
}

/** The money pad on the real sheet: its switch, typed amounts, and what it keeps and gives back. */
async function checkMoney(tab, origin) {
    const tile = (coin) =>
        `document.querySelector('[role="tabpanel"] [data-testid="coin-${coin}"]')`;
    const amount = field('Gold amount');
    const action = (label) => `${TOP}.contains(${button(label)})`;
    const open = async (width) => {
        await setSize(tab, width, 900);
        await openPage(tab, `${origin}/characters/4?tab=gear`);
        await waitUntil(tab, `Boolean(${tile('gold')})`, 'Gear never showed');
        await openFrom(tab, tile('gold'), 'Gold');
    };
    const chooseCoin = async (name) => {
        const coin = `[...${TOP}.querySelectorAll('[role="tab"]')].find((one) => one.textContent === '${name}')`;
        await clickAt(tab, await pointOn(tab, coin));
        await assertOpen(tab, name, `${name} is chosen`);
    };

    await open(390);
    await tab.evaluate(`${TOP}.querySelector('[role="tab"][aria-selected="true"]').focus()`);
    await pressKey(tab, 'ArrowRight');
    await assertOpen(tab, 'Platinum', 'the arrow key moves the coin');
    await assertFocus(tab, `document.activeElement.textContent === 'Platinum'`);
    await chooseCoin('Gold');
    await tab.evaluate(`${field('5 more')}.focus()`);
    await pressKey(tab, 'Enter');
    for (const width of [820, 1440, 390]) {
        await resizeOpen(tab, 'Gold', width);
        assert.ok(await tab.evaluate(action('Spend 5 gold')), `The amount was lost at ${width}`);
    }
    await chooseCoin('Copper');
    await closeWithEscape(tab);
    await assertFocus(tab, `document.activeElement === ${tile('gold')}`);

    // Enter sends a typed amount. When it's refused, the amount stays and so does focus.
    await open(1440);
    await tab.evaluate(`${amount}.focus()`);
    await tab.send('Input.insertText', { text: '2.5' });
    await pressKey(tab, 'Enter');
    await waitUntil(tab, action('Enter an amount'), 'A fraction must not be applied');
    await tab.evaluate(`${amount}.select()`);
    await tab.send('Input.insertText', { text: '2' });
    await waitUntil(tab, action('Spend 2 gold'), 'The button never named the amount');
    assert.ok(!(await tab.evaluate(`Boolean(${TOP}.querySelector('[role="alert"]'))`)));
    await pressKey(tab, 'Enter');
    await waitUntil(tab, `Boolean(${TOP}.querySelector('[role="alert"]'))`, 'No failure showed');
    assert.equal(await tab.evaluate(`${amount}.value`), '2');
    await assertFocus(tab, `document.activeElement === ${amount}`);
    await closeWithEscape(tab);
    await assertFocus(tab, `document.activeElement === ${tile('gold')}`);
}

/** Presses a button from the keyboard. */
async function press(tab, label) {
    await tab.evaluate(`${button(label)}.focus()`);
    await pressKey(tab, 'Enter');
}

/**
 * Puts a finger on the middle of an element, and drags it up unless `distance` is 0.
 *
 * @param tab - The browser tab.
 * @param element - The element, as an expression.
 * @param distance - How far to drag, in points. Defaults to 0, for a tap.
 */
async function touch(tab, element, distance = 0) {
    const { x, y } = await pointOn(tab, element);
    const send = (type, touchPoints) => tab.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x, y }]);
    for (let moved = 40; moved <= distance; moved += 40) {
        await send('touchMove', [{ x, y: y - moved }]);
    }
    await send('touchEnd', []);
}

/** Where the middle of an element is in the window, or a point `fromTop` points down it. */
function pointOn(tab, element, fromTop) {
    return tab.evaluate(`(() => {
        const box = ${element}.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + (${fromTop} ?? box.height / 2) };
    })()`);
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
