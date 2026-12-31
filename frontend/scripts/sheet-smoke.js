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

/**
 * Holds the reply to a sheet's request with keyboard focus on Back, then lets it go. Focus must move to
 * Back on the plate that replaces the loading one, on a first load and after Try again.
 *
 * @param tab - A browser tab. It's left with its API answered by `reply`.
 * @param origin - The web app serving the build.
 * @param apiOrigin - The API's origin.
 * @param reply - Answers a request, as `answerApi` takes it.
 */
async function arrivalTest(tab, origin, apiOrigin, reply) {
    for (const width of [390, 820]) {
        for (const retries of [false, true]) {
            let release;
            const held = new Promise((resolve) => {
                release = resolve;
            });
            // The app gives up on a 4xx straight away, where it would try again after a 5xx.
            let answer = () => (retries ? { status: 403, body: {} } : held);
            await tab.answerApi(apiOrigin, () => answer());
            await setSize(tab, width);
            await openPage(tab, `${origin}/characters/4`);

            if (retries) {
                await waitForText(tab, "Couldn't load this character");
                answer = () => held;
                await tabTo(tab, `document.activeElement.textContent === 'Try again'`);
                await pressKey(tab, 'Enter');
            }
            await waitForText(tab, 'Loading character…');
            await tabTo(tab, `document.activeElement.dataset.plateControl === 'back'`, SHIFT);
            await tab.evaluate('void (window.loadingBack = document.activeElement)');

            release(reply(new URL(`${apiOrigin}/api/v1/characters/4`)));
            await waitForText(tab, 'Brenna Duskhollow');
            await assertPlateControl(tab, 'back');
            assert.ok(
                await tab.evaluate('!window.loadingBack.isConnected'),
                'The loaded plate must have a Back of its own',
            );
            assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 0);
        }
    }
    await tab.answerApi(apiOrigin, reply);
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
    await checkColumnsKept(tab, origin);
    await checkDesktopResize(tab, origin);
    await checkFocusInView(tab, origin);
    await checkInputDuringResize(tab, origin);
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

/** Turns a tablet round and makes a short window taller, and back. Both columns must stay put. */
async function checkColumnsKept(tab, origin) {
    for (const { section, y, playY, sizes } of [
        // Text wraps differently at each width, which must not move the column along with it.
        {
            section: 'spells',
            y: 400,
            playY: 250,
            sizes: [
                [820, 1180],
                [1180, 820],
            ],
        },
        // The taller window has only just enough room to scroll this far.
        {
            section: 'gear',
            y: 60,
            playY: 100,
            sizes: [
                [820, 400],
                [820, 1180],
            ],
        },
    ]) {
        for (const [from, to] of [sizes, sizes.toReversed()]) {
            await openSheet(tab, `${origin}/characters/4?tab=${section}`, ...from);
            await scrollTo(tab, column('play'), playY);
            await scrollTo(tab, column(section), y);

            for (const size of [to, from]) {
                await resize(tab, ...size);
                assert.deepEqual(
                    await tab.evaluate(
                        `[${column('play')}.scrollTop, ${column(section)}.scrollTop]`,
                    ),
                    [playY, y],
                    `Play and ${section} must stay put from ${from} to ${size}`,
                );
            }
        }
    }

    // Too little room for its place, which it gets back unless the player has moved since.
    await openSheet(tab, `${origin}/characters/4?tab=gear`, 820, 400);
    await scrollTo(tab, column('gear'), 300);
    await resize(tab, 820, 1180);
    const { scrollTop, end } = await tab.evaluate(`(() => {
        const { scrollTop, scrollHeight, clientHeight } = ${column('gear')};
        return { scrollTop, end: scrollHeight - clientHeight };
    })()`);
    assert.ok(end > 0 && end < 300, `Gear must have some room to scroll, but not ${end}`);
    // At 2x a page can scroll to half a point, but its heights are only given in whole ones.
    assert.ok(Math.abs(scrollTop - end) < 1, 'Gear must go as far as it can');
    await resize(tab, 820, 400);
    assert.equal(await tab.evaluate(`${column('gear')}.scrollTop`), 300);

    // Turned to a phone's portrait layout, its plate also shrinks and leaves even less room.
    await openSheet(tab, `${origin}/characters/4?tab=gear`, 844, 390);
    await scrollTo(tab, column('gear'), 700);
    await resize(tab, 390, 844);
    await waitForSelector(tab, '[data-testid="sheet-plate-compact"]');
    await resize(tab, 844, 390);
    assert.equal(await tab.evaluate(`${column('gear')}.scrollTop`), 700);

    // Tiny turns of the wheel must add up to a move, not each pass for rounding.
    await resize(tab, 390, 844);
    const bottom = await tab.evaluate(`${SCROLLER}.scrollTop`);
    for (let turn = 1; turn <= 8; turn += 1) {
        await wheel(tab, SCROLLER, -1);
        await waitUntil(tab, `${SCROLLER}.scrollTop === ${bottom - turn}`, 'The page never moved');
    }
    await settle(tab);
    await resize(tab, 844, 390);
    assert.equal(await tab.evaluate(`${column('gear')}.scrollTop`), bottom - 8);

    // The note takes a moment to wrap again, and only then is there room for this place.
    await openSheet(tab, `${origin}/characters/4?tab=character`, 820, 1180);
    await waitUntil(tab, `Boolean(${button('Show all')})`, 'The note never folded');
    await tab.evaluate(`${button('Show all')}.click()`);
    await waitUntil(tab, `Boolean(${button('Show less')})`, 'The note never opened');
    await settle(tab);
    const noteEnd = await tab.evaluate(
        `${column('character')}.scrollHeight - ${column('character')}.clientHeight`,
    );
    await scrollTo(tab, column('character'), noteEnd);
    await resize(tab, 1180, 820);
    await resize(tab, 820, 1180);
    assert.equal(await tab.evaluate(`${column('character')}.scrollTop`), noteEnd);

    // A search in a window that shows all of Gear has nothing to scroll, but still ends its place.
    const search = async (text) => {
        await tab.evaluate(
            `document.querySelector('[aria-label="Find an item"]').focus({ preventScroll: true })`,
        );
        await tab.send('Input.insertText', { text });
    };
    await openSheet(tab, `${origin}/characters/4?tab=gear`, 1366, 1024);
    await scrollTo(tab, column('gear'), 100);
    await resize(tab, 1024, 1366);
    await search('prayer book');
    await settle(tab);
    await tab.evaluate(`document.querySelector('[aria-label="Clear search"]').click()`);
    await settle(tab);
    await resize(tab, 1366, 1024);
    assert.equal(await tab.evaluate(`${column('gear')}.scrollTop`), 0);

    // Typing in a search moves Gear up to the field. That's the player's place now, not the old one.
    await openSheet(tab, `${origin}/characters/4?tab=gear`, 820, 600);
    await resize(tab, 820, 400);
    await scrollTo(tab, column('gear'), 300);
    await search('prayer book');
    await waitUntil(tab, `${column('gear')}.scrollTop < 300`, 'The search never moved Gear');
    await tab.evaluate(`document.querySelector('[aria-label="Clear search"]').click()`);
    await settle(tab);
    const place = await tab.evaluate(`${column('gear')}.scrollTop`);
    await resize(tab, 820, 600);
    assert.equal(await tab.evaluate(`${column('gear')}.scrollTop`), place);
}

/** Every pair of sizes where the second would leave Brenna's Find a spell below the window. */
const FIND_FIELD_RESIZES = [
    [
        [390, 844],
        [844, 390],
    ],
    // Her casting cards stop sharing a row, which makes everything above the field taller.
    [
        [1024, 500],
        [1023, 500],
    ],
];

/** Whether Brenna's Find a spell has focus. */
const IN_FIND_FIELD = `document.activeElement.matches('[aria-label="Find a spell"]')`;

/** Resizes with keyboard focus on a control that shows, then on one that was scrolled away. */
async function checkFocusInView(tab, origin) {
    for (const [from, to] of FIND_FIELD_RESIZES) {
        await openSheet(tab, `${origin}/characters/4?tab=spells`, ...from);
        await tabTo(tab, IN_FIND_FIELD);
        await assertFocusInView(tab, from);
        const before = await tab.evaluate(FOCUSED_TOP);
        // Tab goes through Play on a wide sheet, which scrolls it. A phone showing Spells has no Play.
        const playY = await tab.evaluate(`${column('play')}?.scrollTop ?? 0`);

        await resize(tab, ...to);
        await assertFocus(tab, IN_FIND_FIELD);
        await assertFocusInView(tab, to);
        assert.equal(await tab.evaluate(`${column('play')}.scrollTop`), playY);

        await resize(tab, ...from);
        await assertFocus(tab, IN_FIND_FIELD);
        assert.equal(await tab.evaluate(FOCUSED_TOP), before, 'The field must go back');
    }

    // The plate collapses in reply, which leaves less to scroll than under the tall one.
    await openSheet(tab, `${origin}/characters/4?tab=spells`, 390, 844);
    await tabTo(tab, IN_FIND_FIELD);
    await resize(tab, 390, 500);
    await waitForSelector(tab, '[data-testid="sheet-plate-compact"]');
    await assertFocusInView(tab, '390 × 500');
    const below = await tab.evaluate(
        'innerHeight - document.activeElement.getBoundingClientRect().bottom',
    );
    assert.ok(Math.abs(below - 12) <= 1, `The field must only just clear the end, not by ${below}`);

    // Growing a little at a time, the plate must stay compact while a tall one would hide the field.
    await resize(tab, 390, 550);
    await assertPlateStill(tab, async () => {
        for (let height = 551; height <= 555; height += 1) await resize(tab, 390, height);
    });
    await assertFocusInView(tab, '390 × 555');

    // A tall plate's height isn't known yet when the wide one goes.
    await openSheet(tab, `${origin}/characters/4?tab=spells`, 720, 650);
    await tabTo(tab, IN_FIND_FIELD);
    await resize(tab, 719, 650);
    await assertPlateStill(tab, () => settle(tab));
    await assertFocusInView(tab, '719 × 650');

    // The tall plate wraps onto more lines at 360. Back at 412, it must return with its own height.
    await openSheet(tab, `${origin}/characters/4?tab=spells`, 412, 732);
    await tabTo(tab, IN_FIND_FIELD);
    await resize(tab, 360, 680);
    await waitForSelector(tab, '[data-testid="sheet-plate-compact"]');
    await assertFocusInView(tab, '360 × 680');
    await resize(tab, 412, 732);
    await assertAtTop(tab);
    await assertFocusInView(tab, '412 × 732');

    // The note wraps onto more lines, which it only finds out after the sheet has rendered.
    await openSheet(tab, `${origin}/characters/4?tab=character`, 1000);
    // Tab goes through the field, which opens the note. Fold it, to open it from the button.
    await tabTo(tab, `document.activeElement.textContent === 'Show less'`);
    await pressKey(tab, 'Enter');
    await settle(tab);
    await assertFocus(tab, `document.activeElement.textContent === 'Show all'`);
    await pressKey(tab, 'Enter');
    await settle(tab);
    await assertFocusInView(tab, 1000);
    await resize(tab, 820);
    await assertFocus(tab, `document.activeElement.textContent === 'Show less'`);
    await assertFocusInView(tab, 820);

    // Drags the corner of the window, at a pace where one size settles as the next arrives.
    await openSheet(tab, `${origin}/characters/4?tab=spells`, 1024, 700);
    await tabTo(tab, IN_FIND_FIELD);
    for (let step = 1; step <= 18; step += 1) {
        await setSize(tab, 1024 - step * 14, 700 - step * 17);
        await tab.evaluate('new Promise((resolve) => setTimeout(resolve, 100))');
    }
    await resize(tab, 772, 394);
    await assertFocus(tab, IN_FIND_FIELD);
    await assertFocusInView(tab, 'the end of a drag');

    await resize(tab, 1024, 500);
    await scrollTo(tab, column('spells'), 500);
    await resize(tab, 1023, 500);
    await assertFocus(tab, IN_FIND_FIELD);
    assert.equal(await tab.evaluate(`${column('spells')}.scrollTop`), 500);
}

/**
 * Fails if the plate's height changes in any frame while something else happens.
 *
 * @param tab - The browser tab.
 * @param during - Makes it happen, and waits for it to be over.
 */
async function assertPlateStill(tab, during) {
    await tab.evaluate(`(() => {
        window.plateHeights = new Set();
        const watch = () => {
            const slot = document.querySelector('[data-testid="sheet-plate-slot"]');
            window.plateHeights.add(slot.getBoundingClientRect().height);
            window.watching = requestAnimationFrame(watch);
        };
        watch();
    })()`);
    await during();
    const heights = await tab.evaluate(
        'cancelAnimationFrame(window.watching), [...window.plateHeights]',
    );
    assert.equal(heights.length, 1, `The plate must keep its height, not go through ${heights}`);
}

/** Scrolls and presses Tab right beside a resize, which must not undo either. */
async function checkInputDuringResize(tab, origin) {
    // Once the page has the new size, but before the sheet has settled.
    await openSheet(tab, `${origin}/characters/4?tab=spells`, 390, 844);
    await tabTo(tab, IN_FIND_FIELD);
    await setSize(tab, 390, 800);
    await wheel(tab, SCROLLER, 560);
    // The browser can animate the wheel.
    await waitUntil(tab, `${SCROLLER}.scrollTop === 560`, 'The page never kept its scroll');
    await settle(tab);
    assert.equal(await tab.evaluate(`${SCROLLER}.scrollTop`), 560, 'The page must stay put');

    // Just before the new size, which the browser tells of first.
    await openSheet(tab, `${origin}/characters/4?tab=gear`, 820, 400);
    await scrollTo(tab, column('play'), 100);
    await scrollTo(tab, column('gear'), 60);
    await wheel(tab, column('gear'), 150);
    await setSize(tab, 821, 400);
    await waitUntil(tab, `${column('gear')}.scrollTop === 210`, 'Gear never kept its scroll');
    await settle(tab);
    assert.deepEqual(
        await tab.evaluate(`[${column('play')}.scrollTop, ${column('gear')}.scrollTop]`),
        [100, 210],
        'Gear must keep the scroll and Play must stay put',
    );

    // Between two sizes, onto a control that the second would push out of view.
    await openSheet(tab, `${origin}/characters/4?tab=spells`, 1025, 500);
    await tabTo(tab, IN_FIND_FIELD);
    await pressKey(tab, 'Tab', SHIFT);
    await setSize(tab, 1024, 500);
    await pressKey(tab, 'Tab');
    await resize(tab, 1023, 500);
    await assertFocus(tab, IN_FIND_FIELD);
    await assertFocusInView(tab, 'the size after pressing Tab');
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
    await scrollTo(tab, column('stats'), 550);
    await scrollTo(tab, column('gear'), 100);
    await tab.evaluate(`(() => {
        window.focusedSkill = ${column('stats')}.querySelector('[aria-label^="Stealth"]');
        window.focusedSkill.focus({ preventScroll: true });
    })()`);
    await assertFocusInView(tab, 1440);

    for (const width of [1280, 1920]) {
        await resize(tab, width);
        for (const [section, y] of [
            ['play', 200],
            ['stats', 550],
            ['gear', 100],
        ]) {
            assert.equal(
                await tab.evaluate(`${column(section)}.scrollTop`),
                y,
                `${section} must stay put at ${width}`,
            );
        }
        await assertFocus(tab, 'document.activeElement === window.focusedSkill');
        await assertFocusInView(tab, width);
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
    await checkWarningFocusKept(tab, origin);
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

    // The plate puts its parts in another order at each of these widths, without replacing them.
    for (const control of ['rest', 'hit-points', 'armor']) {
        await focusPlateControl(tab, control);
        await tab.evaluate('void (window.focusedControl = document.activeElement)');
        for (const width of [1180, 1440, 1180, 820]) {
            await resize(tab, width);
            await assertPlateControl(tab, control);
            await assertFocus(tab, 'document.activeElement === window.focusedControl');
            await assertOnTop(tab, `${control} at ${width}`);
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

/** Moves warnings between a phone's page and Play's column, with focus on the second one's button. */
async function checkWarningFocusKept(tab, origin) {
    const inFix = `document.activeElement.textContent === 'Fix'`;
    await openSheet(tab, `${origin}/characters/4?tab=gear`, 820);
    await scrollTo(tab, column('play'), 200);
    await resize(tab, 390);
    await changeSheet(tab, {
        warnings: [
            {
                code: 'unresolved_reference',
                lead: 'Hunger of Hadar is no longer in your sources.',
                detail: 'The saved spell stays on the sheet.',
                target_id: 'spell-1',
            },
            {
                code: 'resource_over_maximum',
                lead: 'Pact magic is above its maximum.',
                detail: 'Set it to the maximum of 2.',
                target_id: 'res-1',
            },
        ],
    });
    await waitForText(tab, 'Pact magic is above its maximum.');
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-gear"]').focus()`);
    await tabTo(tab, inFix);
    await assertFocusInView(tab, 390);

    // Play goes back to where it was scrolled, which would hide the button.
    for (const width of [820, 390, 1440, 390]) {
        await resize(tab, width);
        await assertFocus(tab, inFix);
        await assertFocusInView(tab, width);
    }

    const inTab = `document.activeElement.matches('[data-testid="sheet-tab-gear"]')`;
    const message = "Focus never left a warning that's gone for the selected tab";
    await changeSheet(tab, { warnings: [] });
    await waitUntil(tab, inTab, message);

    // Only their text tells these apart. The quote mark is one that a selector would trip over.
    const [first, second] = ['"Hex" is gone.', 'Bane is gone.'].map((lead) => ({
        code: 'unresolved_reference',
        lead,
        detail: 'The saved spell stays on the sheet.',
        target_id: null,
    }));
    await changeSheet(tab, { warnings: [first, second] });
    await waitForText(tab, 'Bane is gone.');
    const inSecond = `document.activeElement.dataset.warningControl?.includes('Bane')`;
    await tabTo(tab, inSecond);
    await changeSheet(tab, { warnings: [second] });
    await waitUntil(
        tab,
        `!document.body.innerText.includes('"Hex" is gone.')`,
        'The first warning never went',
    );
    await assertFocus(tab, inSecond);

    await changeSheet(tab, { warnings: [first, second] });
    await waitForText(tab, '"Hex" is gone.');
    await tab.evaluate(`document.querySelector('[data-testid="sheet-tab-gear"]').focus()`);
    await tabTo(tab, `document.activeElement.dataset.warningControl?.includes('Hex')`);
    await resize(tab, 820);
    await assertFocus(tab, `document.activeElement.dataset.warningControl?.includes('Hex')`);
    await changeSheet(tab, { warnings: [second] });
    await waitUntil(tab, inTab, message);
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
        conditions: [
            {
                key: 'poisoned',
                name: 'Poisoned',
                instances: 1,
                effects: [
                    {
                        id: 'poisoned',
                        source: 'player',
                        source_name: null,
                        ends: { kind: 'by_hand', rounds: null },
                    },
                ],
            },
        ],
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

/** The notes field in the page. */
const NOTE = `document.querySelector('[data-testid="note"] textarea')`;

/** A button in the page, by its whole label. */
const button = (label) =>
    `[...document.querySelectorAll('button')].find((one) => one.textContent === '${label}')`;

/**
 * Scrolls, types and saves in Brenna's notes in Chromium, on a phone and beside the columns. Jest has
 * no layout, scrolling or real focus.
 *
 * @param tab - A browser tab. It's left answering the API with `reply`.
 * @param origin - The web app serving the build.
 * @param apiOrigin - The API's origin, whose replies this fakes. Its saves must never reach Rails.
 * @param reply - Answers everything but a save, in the way `answerApi` describes.
 */
async function notesTest(tab, origin, apiOrigin, reply) {
    const url = '/api/v1/characters/4';
    const { body: original } = reply(new URL(url, apiOrigin));
    // What a save answers, and the sheet that every other request gets.
    let saveReply;
    let sheet;
    await tab.answerApi(apiOrigin, ({ pathname }) => {
        if (pathname === `${url}/notes`) return saveReply;
        return pathname === url
            ? { status: 200, body: sheet }
            : reply(new URL(pathname, apiOrigin));
    });
    const newSheet = (notes) => ({ ...sheet, notes, lock_version: sheet.lock_version + 1 });
    const failed = { status: 500, body: { error: { code: 'server_error', message: 'Failed' } } };
    const stale = { status: 409, body: { error: { code: 'stale_version', message: 'Stale' } } };
    const inNotes = `${NOTE}.closest('[data-testid="block"]').contains(document.activeElement)`;

    for (const [width, height, scroller] of [
        [390, 700, SCROLLER],
        [820, 700, column('character')],
    ]) {
        sheet = original;
        saveReply = failed;
        await openSheet(tab, `${origin}/characters/4?tab=character`, width, height);
        await waitUntil(tab, `Boolean(${button('Show all')})`, 'The note never folded');

        // A wheel over the field scrolls the page, folded or open, and never the text inside it.
        const wheelOver = async (state) => {
            const top = await tab.evaluate(`${scroller}.scrollTop`);
            await wheel(tab, `${NOTE}.parentElement`, -120);
            await waitUntil(
                tab,
                `${scroller}.scrollTop < ${top}`,
                `The ${state} note swallowed the wheel at ${width}`,
            );
            assert.equal(await tab.evaluate(`${NOTE}.scrollTop`), 0);
        };
        await tab.evaluate(`${NOTE}.parentElement.scrollIntoView({ block: 'center' })`);
        await settle(tab);
        await wheelOver('folded');

        // Typing at the end, a new line at a time, stays in view as the field grows.
        await tab.evaluate(`${NOTE}.focus()`);
        await waitUntil(tab, `Boolean(${button('Show less')})`, 'The note never opened');
        await settle(tab);
        await tab.evaluate(
            `${NOTE}.setSelectionRange(${original.notes.length}, ${original.notes.length})`,
        );
        for (const line of ['Ask Tamsin', 'about the map']) {
            await pressKey(tab, 'Enter');
            await tab.send('Input.insertText', { text: line });
            await settle(tab);
        }
        const typed = `${original.notes}\nAsk Tamsin\nabout the map`;
        assert.equal(await tab.evaluate(`${NOTE}.value`), typed);
        assert.ok(
            await tab.evaluate(`(() => {
                const { bottom } = ${NOTE}.getBoundingClientRect();
                return ${NOTE}.scrollHeight <= ${NOTE}.clientHeight && bottom <= innerHeight + 10;
            })()`),
            `The last line typed must be in view at ${width}`,
        );
        await wheelOver('open');
        await assertFocus(tab, `document.activeElement === ${NOTE}`);

        // Try again goes once it's pressed, and focus stays beside the note.
        await waitUntil(tab, `Boolean(${button('Try again')})`, 'The save never failed');
        await tabTo(tab, `document.activeElement === ${button('Try again')}`);
        sheet = newSheet(typed);
        saveReply = { status: 200, body: sheet };
        await pressKey(tab, 'Enter');
        await waitForText(tab, 'Saved');
        await assertFocus(tab, inNotes);

        // So do both choices, after another device changed the note.
        let note = typed;
        for (const choice of ['Use the newer note', 'Keep my draft']) {
            const newer = `${note}\nFrom the tablet`;
            const kept = choice === 'Keep my draft' ? `Yes ${note}` : newer;
            sheet = newSheet(newer);
            saveReply = stale;
            await tab.evaluate(`${NOTE}.focus(); ${NOTE}.setSelectionRange(0, 0)`);
            await tab.send('Input.insertText', { text: 'Yes ' });
            await settle(tab);
            const line = await tab.evaluate(`${NOTE}.getBoundingClientRect().top`);
            await waitUntil(tab, `Boolean(${button(choice)})`, 'The two notes never showed');
            // The newer note comes in above, without moving the line being typed.
            await waitUntil(
                tab,
                `Math.abs(${NOTE}.getBoundingClientRect().top - ${line}) <= 1`,
                `The newer note moved the draft at ${width}`,
            );
            await tabTo(tab, `document.activeElement === ${button(choice)}`);
            if (kept !== newer) sheet = newSheet(kept);
            saveReply = { status: 200, body: sheet };
            await pressKey(tab, 'Enter');
            await waitUntil(
                tab,
                `!${button(choice)} && ${NOTE}.value === ${JSON.stringify(kept)}`,
                `${choice} never settled it`,
            );
            await assertFocus(tab, inNotes);
            note = kept;
        }
    }

    // A draft and its focus survive the change from a phone's page to columns.
    sheet = original;
    saveReply = failed;
    await openSheet(tab, `${origin}/characters/4?tab=character`, 719, 700);
    await waitUntil(tab, `Boolean(${NOTE})`, 'The note never showed');
    await tab.evaluate(`${NOTE}.focus()`);
    await tab.send('Input.insertText', { text: 'Draft ' });
    await waitForText(tab, 'Try again');
    await resize(tab, 820, 700);
    assert.ok(await tab.evaluate(`${NOTE}.value.includes('Draft ')`));
    await waitForText(tab, 'Try again');
    await assertFocus(tab, `document.activeElement === ${NOTE}`);

    await tab.answerApi(apiOrigin, reply);
}

/** What a focus ring needs outside its control, in points: a gap of 3 and a line of 2. */
const RING_ROOM = 5;

/** DevTools' bit for the Shift key. */
const SHIFT = 8;

/**
 * Spends and restores uses with the mouse and the keyboard, and has a save fail. Both columns have to
 * follow. Leaves the tab answering from `reply` again.
 */
async function countersTest(tab, origin, apiOrigin, reply) {
    const url = '/api/v1/characters/4';
    const { body: original } = reply(new URL(url, apiOrigin));
    // The sheet that a save or a read gets, and whether saves fail.
    let sheet = original;
    let failing = false;
    await tab.answerApi(apiOrigin, ({ pathname }) => {
        if (pathname.startsWith(`${url}/resources/`) && failing) {
            return { status: 500, body: { error: { code: 'server_error', message: 'Failed' } } };
        }
        return pathname.startsWith(url)
            ? { status: 200, body: sheet }
            : reply(new URL(pathname, apiOrigin));
    });
    /** Has the API's next saved sheet leave this many uses of a resource. */
    const saveAs = (name, current) => {
        const resources = sheet.resources.map((one) =>
            one.name === name ? { ...one, current } : one,
        );
        sheet = { ...sheet, resources, lock_version: sheet.lock_version + 1 };
    };
    const counter = (name) => `document.querySelector('[role="spinbutton"][aria-label="${name}"]')`;
    const shows = (name, count) =>
        waitUntil(
            tab,
            `${counter(name)}?.getAttribute('aria-valuetext') === '${count} left'`,
            `${name} never showed ${count}`,
        );
    const clickBox = async (name, index) => {
        const { x, y } = await tab.evaluate(`(() => {
            const { x, y, width, height } = ${counter(name)}.children[${index}].getBoundingClientRect();
            return { x: x + width / 2, y: y + height / 2 };
        })()`);
        await clickAt(tab, { x, y });
    };

    await openSheet(tab, `${origin}/characters/4?tab=spells`, 1440, 900);
    await waitUntil(tab, `Boolean(${counter('Two slots')})`, 'The casting card never showed');
    saveAs('Pact magic', 0);
    await clickBox('Pact magic', 0);
    await shows('Pact magic', '0 of 2');
    await shows('Two slots', '0 of 2');
    saveAs('Magic initiate', 0);
    await clickBox('One casting', 0);
    await shows('One casting', '0 of 1');
    await shows('Magic initiate', '0 of 1');

    // Each key changes the count without scrolling the column.
    const ring = 'Ring of spell storing';
    await setSize(tab, 1440, 500);
    await tab.evaluate(`${counter(ring)}.focus()`);
    await settle(tab);
    const top = await tab.evaluate(`${column('play')}.scrollTop`);
    for (const [key, count] of [
        ['ArrowDown', 2],
        ['ArrowRight', 3],
        ['End', 5],
        ['Home', 0],
    ]) {
        saveAs(ring, count);
        await pressKey(tab, key);
        await shows(ring, `${count} of 5`);
        await settle(tab);
    }
    assert.equal(await tab.evaluate(`${column('play')}.scrollTop`), top);

    // The strip's button goes once it's pressed, and focus goes to the boxes.
    await setSize(tab, 1440, 900);
    failing = true;
    await clickBox('Two slots', 0);
    await waitUntil(tab, `Boolean(${button('Try again')})`, 'The save never failed');
    await shows('Pact magic', '0 of 2');
    await tab.evaluate(`${button('Try again')}.focus()`);
    failing = false;
    saveAs('Pact magic', 1);
    await pressKey(tab, 'Enter');
    await shows('Two slots', '1 of 2');
    await waitUntil(tab, `!${button('Try again')}`, 'The strip never went');
    await assertFocus(tab, `document.activeElement === ${counter('Pact magic')}`);

    // On a phone the other tab opens with the count just changed.
    await openSheet(tab, `${origin}/characters/4`, 390, 812);
    await waitUntil(tab, `Boolean(${counter('Pact magic')})`, 'Resources never showed');
    saveAs('Pact magic', 0);
    await clickBox('Pact magic', 0);
    await shows('Pact magic', '0 of 2');
    await showTab(tab, 'spells', 'Two slots');
    await shows('Two slots', '0 of 2');

    await tab.answerApi(apiOrigin, reply);
}

/** Opens a sheet, by default in a window short enough for every section to scroll. */
async function openSheet(tab, url, width, height) {
    await setSize(tab, width, height);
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
        await clickAt(tab, { x, y });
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

/** Presses and releases the mouse at a point in the window. */
async function clickAt(tab, { x, y }) {
    for (const type of ['mousePressed', 'mouseReleased']) {
        await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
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
    await settle(tab);
}

/** Waits for longer than React Native Web takes to report the end of a scroll, which is 100 ms. */
async function settle(tab) {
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

/** Turns the mouse wheel over the middle of an element, without waiting for it to scroll. */
async function wheel(tab, element, deltaY) {
    const { x, y } = await tab.evaluate(`(() => {
        const box = ${element}.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    })()`);
    await tab.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
}

/** The key codes DevTools needs to act on each key the tests press. */
const KEY_CODES = {
    Tab: 9,
    Enter: 13,
    Escape: 27,
    End: 35,
    Home: 36,
    ArrowRight: 39,
    ArrowDown: 40,
};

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
            // A browser only presses a button for an Enter that types something.
            ...(key === 'Enter' && type === 'rawKeyDown' ? { type: 'keyDown', text: '\r' } : {}),
        });
    }
}

/** Presses Tab, with `modifiers` held, until `expression` is true of what has focus in the page. */
async function tabTo(tab, expression, modifiers = 0) {
    for (let press = 0; press < 60; press += 1) {
        await pressKey(tab, 'Tab', modifiers);
        if (await tab.evaluate(expression)) return;
    }
    throw new Error(`Tab never reached ${expression}`);
}

/** Where the top of what has focus is in the window. */
const FOCUSED_TOP = 'document.activeElement.getBoundingClientRect().top';

/** Fails unless all of what has focus shows between the pinned header and the end of the window. */
async function assertFocusInView(tab, size) {
    const { top, bottom, start, end } = await tab.evaluate(`(() => {
        const { top, bottom } = document.activeElement.getBoundingClientRect();
        const header = document.querySelector('[data-testid="sheet-header"]');
        return { top, bottom, start: header.getBoundingClientRect().bottom, end: innerHeight };
    })()`);
    assert.ok(
        top >= start && bottom <= end,
        `What has focus must be from ${start} to ${end} at ${size}, not ${top} to ${bottom}`,
    );
}

/** Fails unless what has focus is in the window with nothing over the middle of it. */
async function assertOnTop(tab, name) {
    assert.ok(
        await tab.evaluate(`(() => {
            const box = document.activeElement.getBoundingClientRect();
            const middle = [box.x + box.width / 2, box.y + box.height / 2];
            return (
                box.left >= 0 && box.top >= 0 &&
                box.right <= innerWidth && box.bottom <= innerHeight &&
                document.activeElement.contains(document.elementFromPoint(...middle))
            );
        })()`),
        `${name} must be in full view`,
    );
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

module.exports = {
    smokeTest,
    arrivalTest,
    resizeTest,
    notesTest,
    countersTest,
    openPage,
    clickAt,
    showTab,
    scrollToSkills,
    collapsePlate,
    setSize,
    pressKey,
    waitUntil,
    assertFocus,
    SHIFT,
};
