const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');

const alarra = require('../../contracts/character-sheet/alarra.json');
const brenna = require('../../contracts/character-sheet/brenna.json');
const thorn = require('../../contracts/character-sheet/thorn.json');
const vesper = require('../../contracts/character-sheet/vesper.json');
const restExamples = require('../../contracts/character-sheet/writes/rest.json');
const { waitForText } = require('./a11y/check-pages');
const {
    captureMockups,
    findFrame,
    namingFrame,
    resize,
    withCaptureBrowser,
} = require('./mockup-frames');
const {
    clickAt,
    collapsePlate,
    openPage,
    resizeTest,
    scrollToSkills,
    showTab,
    smokeTest,
    waitUntil,
} = require('./sheet-smoke');
const { withWebBuild } = require('./web-build');

/** How long an action has to lead to its text, in milliseconds. */
const SHOWS_TIMEOUT = 10000;
const CHARACTERS = '/api/v1/characters';
/** Highest level first, then by name, as the API sorts them by default. */
const SHEETS = [thorn, alarra, vesper, brenna];

/** API replies for the states that need one, whatever the entry's data. See `answerApi`. */
const STATE_REPLIES = {
    loading: () => null,
    failed: () => ({ networkError: 'ConnectionRefused' }),
    unauthorized: () => error(401, 'unauthorized'),
};
/** How the faked API answers each kind of `save`, given the sheet with the entry's changes. */
const SAVE_REPLIES = {
    held: () => null,
    failed: () => error(500, 'server_error'),
    stale: () => error(409, 'stale_version'),
    saved: (sheet) => ({ status: 200, body: sheet }),
};
const STATES = ['compact', 'skills', ...Object.keys(STATE_REPLIES)];
const TABS = ['play', 'stats', 'spells', 'gear', 'character'];
/** Where an entry's API replies come from. One that leaves `data` out gets the fixtures. */
const DATA_SOURCES = ['fixtures', 'seeded'];

/** Answers the list and each sheet from the golden fixtures, as the app's fixture mode does. */
function fixtureReply({ pathname }) {
    if (pathname === CHARACTERS) return { status: 200, body: { characters: SHEETS, drafts: [] } };

    const sheet = SHEETS.find(({ id }) => pathname === `${CHARACTERS}/${id}`);
    return sheet ? { status: 200, body: sheet } : error(404, 'not_found');
}

/**
 * Answers an entry's requests from the fixtures, starting from its `given`, and any change as its `save`
 * says. After one, reads get the sheet with the entry's changes. A rest's previews come from `previews`.
 * Nothing outlives the entry, so the next one starts clean.
 */
function savingReply({ save, sheet: changes, given = {}, previews = [] }) {
    /** Each character read so far, by id, as it is now. */
    const sheets = {};
    let asked = 0;
    return (url, method) => {
        const [id, ...rest] = url.pathname.slice(CHARACTERS.length + 1).split('/');
        const original = SHEETS.find((one) => one.id === id);
        if (!original) return fixtureReply(url);
        const current = (sheets[id] ??= withChanges(original, given));
        if (method === 'GET') return { status: 200, body: current };

        const preview =
            rest.join('/') === 'rest/preview' && previews[Math.min(asked++, previews.length - 1)];
        if (preview && preview !== 'stale') {
            const body = { ...findPreview(preview), lock_version: current.lock_version };
            return { status: 200, body };
        }
        if (changes) {
            const lock_version = current.lock_version + 1;
            sheets[id] = { ...withChanges(current, changes), lock_version };
        }
        return SAVE_REPLIES[preview || save](sheets[id]);
    };
}

/** A copy of a sheet with other fields. A list's changes are by row id, as in the shared examples. */
function withChanges(sheet, changes) {
    const changed = Object.entries(changes).map(([field, change]) => {
        const rows = sheet[field];
        const isById = Array.isArray(rows) && !Array.isArray(change);
        return [field, isById ? rows.map((row) => ({ ...row, ...change[row.id] })) : change];
    });
    return { ...sheet, ...Object.fromEntries(changed) };
}

/** A rest's preview, given whole or by the name of the shared example that has it. */
function findPreview(preview) {
    if (typeof preview !== 'string') return preview;
    return restExamples.find(({ name }) => name === preview)?.preview;
}

function error(status, code) {
    return { status, body: { error: { code, message: 'Capture reply' } } };
}

/**
 * Screenshots each entry's mockup frame as `<frame>-mockup.png`, then the app as `<frame>-app.png` for
 * those with a route, all in one Chromium. Every app shot shares one release build, apart from the
 * component library's, which only a development build has.
 *
 * @param options.entries - The step's manifest entries, in capture order. `frontend/README.md`
 *   describes their fields.
 * @param options.output - An existing folder for the screenshots.
 * @param options.api - The API origin the release build calls, which only seeded entries reach.
 * @param options.mockups - The folder of mockups. Defaults to the repository's.
 */
async function captureFrames({ entries, output, api, mockups }) {
    for (const entry of entries) findFrame(entry, mockups);

    for (const entry of entries) checkActions(entry);

    const appEntries = entries.filter(({ route }) => route);
    for (const { frame, shows, tab, state, data } of appEntries) {
        if (!shows) throw new Error(`Frame ${frame}: add "shows", text that's on the loaded page`);
        if (state !== undefined && !STATES.includes(state)) {
            throw new Error(`Frame ${frame}: unknown state "${state}", not ${STATES.join(', ')}`);
        }
        if (tab !== undefined && !TABS.includes(tab)) {
            throw new Error(`Frame ${frame}: unknown tab "${tab}", not ${TABS.join(', ')}`);
        }
        // Any other value would get the fixtures, so a typo in "seeded" would skip Rails unnoticed.
        if (data !== undefined && !DATA_SOURCES.includes(data)) {
            throw new Error(
                `Frame ${frame}: unknown data "${data}", not ${DATA_SOURCES.join(', ')}`,
            );
        }
    }

    const isLibrary = ({ route }) => route.split('?')[0] === '/component-library';
    // The smoke tests need the release build, even when that has no frames of its own.
    const seeded = appEntries.some(({ data }) => data === 'seeded');
    const builds = [
        { dev: false, smoke: seeded, frames: appEntries.filter((entry) => !isLibrary(entry)) },
        { dev: true, smoke: false, frames: appEntries.filter(isLibrary) },
    ];
    await withCaptureBrowser(async (tab) => {
        const shots = entries.map(({ mockup, frame, mockupScroll }) => ({
            mockup,
            frame,
            query: mockupScroll && `scroll=${mockupScroll}`,
        }));
        await captureMockups(tab, shots, {
            mockups,
            save: ({ frame }, png) => writeFileSync(path.join(output, `${frame}-mockup.png`), png),
        });

        for (const { dev, smoke, frames } of builds) {
            if (!smoke && frames.length === 0) continue;

            await withWebBuild({ dev }, async (origin) => {
                if (smoke) {
                    await resize(tab, '390x812');
                    await smokeTest(tab, origin);
                    await resizeTest(tab, origin);
                    console.log('Seeded sheet smoke tests passed');
                }
                for (const entry of frames) {
                    const image = await namingFrame(entry.frame, () =>
                        capture(tab, { origin, api, entry }),
                    );
                    writeFileSync(path.join(output, `${entry.frame}-app.png`), image, 'base64');
                }
            });
        }
    });
}

/** Refuses an entry whose actions or save the capture can't do, before anything is built. */
function checkActions({ frame, route, data, save, sheet, previews = [], actions = [] }) {
    const refuse = (problem) => {
        throw new Error(`Frame ${frame}: ${problem}`);
    };
    if (!Array.isArray(actions)) refuse('actions must be a list');
    if (save !== undefined && !Object.keys(SAVE_REPLIES).includes(save)) {
        refuse(`unknown save "${save}", not ${Object.keys(SAVE_REPLIES).join(', ')}`);
    }
    if (!Array.isArray(previews)) refuse('previews must be a list');
    for (const preview of previews) {
        if (preview === 'stale' ? !sheet : !findPreview(preview)) {
            refuse(
                preview === 'stale'
                    ? 'a stale preview needs "sheet"'
                    : `no rest called "${preview}"`,
            );
        }
    }
    if (!route && (save || actions.length > 0)) refuse('actions and save need a route');
    if (['stale', 'saved'].includes(save) && !sheet) refuse(`save "${save}" needs "sheet"`);
    // A change saved to Rails would show in every seeded frame after it.
    if (actions.length > 0 && data === 'seeded') refuse('actions need fixtures, not seeded data');
    if (!actions.every(isAction)) {
        refuse(
            'each action needs "shows", and "press" or both "type" and "into". Only a press can have "at", a number from 0 to under 1, or "random", a list of them',
        );
    }
}

/** Whether an action is a press, with or without a list of random numbers, or some typing. */
function isAction(action) {
    const { press, at, random, type, into, shows } = action ?? {};
    const areText = (...values) => values.every((one) => one && typeof one === 'string');
    if (press === undefined) {
        return areText(type, into, shows) && random === undefined && at === undefined;
    }

    // Math.random never gets as far as 1, which would roll past a die's last face.
    const isShare = (one) => typeof one === 'number' && one >= 0 && one < 1;
    const fixesRandom = Array.isArray(random) && random.every(isShare);
    const onlyPresses = type === undefined && into === undefined;
    return (
        areText(press, shows) &&
        onlyPresses &&
        (at === undefined || isShare(at)) &&
        (random === undefined || fixesRandom)
    );
}

/** Loads an entry's route in its state, and resolves to the screenshot in base64. */
async function capture(tab, { origin, api, entry }) {
    const { frame, viewport, data, state, save, given, previews, actions = [] } = entry;
    console.log('Capturing frame', frame);
    await resize(tab, viewport);
    const fixtures = save || given || previews ? savingReply(entry) : fixtureReply;
    const reply = STATE_REPLIES[state] ?? (data === 'seeded' ? null : fixtures);
    if (reply) await tab.answerApi(api, reply);
    else {
        // The last page can still have a change to save, which must never reach Rails.
        await openPage(tab, 'about:blank');
        await waitUntil(tab, `location.href === 'about:blank'`, 'The last page never closed');
        await tab.disableApi();
    }

    await showEntry(tab, origin, entry);
    for (const action of actions) await act(tab, action);
    if (actions.length > 0) {
        // A blinking cursor would make two pictures differ, and a pad can focus its field by itself.
        await tab.evaluate(
            `document.head.insertAdjacentHTML('beforeend', '<style>* { caret-color: transparent !important; }</style>')`,
        );
    }
    await tab.evaluate(
        'document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))',
    );
    const { data: image } = await tab.send('Page.captureScreenshot');
    return image;
}

/** Opens an entry's route, then its tab, and scrolls as its state asks. */
async function showEntry(tab, origin, { route, shows, tab: section, state }) {
    await openPage(tab, origin + route);
    if (section) await showTab(tab, section, shows);
    else await waitForText(tab, shows);

    if (state === 'compact') {
        await collapsePlate(tab);
        // Bring the first row back into view without reaching the 16-point expansion threshold.
        await tab.evaluate(`document.querySelector('[data-testid="sheet-scroll"]').scrollTop = 17`);
    }
    if (state === 'skills') await scrollToSkills(tab);
}

/**
 * Presses a control or types in a field, then waits for what that leads to and brings it into view.
 *
 * @param tab - The browser tab, showing the page.
 * @param action.press - The accessible name of the control to press with the mouse.
 * @param action.at - Where to press, as a share of the control's width from its left. Defaults to the middle.
 * @param action.random - What `Math.random` returns next, in order, so that a press rolls chosen faces:
 *   0.7 is a 6 on a d8. The real one takes over afterwards.
 * @param action.type - The text to add at the end of a field.
 * @param action.into - The field's accessible name.
 * @param action.shows - The whole of a text or an accessible name that the action leads to.
 */
async function act(tab, { press, at = 0.5, random = [], type, into, shows }) {
    // Waiting for something that's already there would let an action that does nothing pass.
    if ((await findNamed(tab, shows)).length > 0) {
        throw new Error(
            `"${shows}" was there before ${press ? 'pressing' : 'typing in'} "${press ?? into}"`,
        );
    }
    const control = await findControl(tab, press ?? into);
    if (press) {
        await tab.send('DOM.scrollIntoViewIfNeeded', control);
        const { model } = await tab.send('DOM.getBoxModel', control);
        const [left, top, , , right, bottom] = model.border;
        await tab.evaluate(`(() => {
            const next = ${JSON.stringify(random)};
            const { random } = Math;
            Math.random = () => next.shift() ?? random();
        })()`);
        await clickAt(tab, { x: left + (right - left) * at, y: (top + bottom) / 2 });
        // Off the page, so that nothing is drawn as hovered.
        await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: -1, y: -1 });
    } else {
        await tab.send('DOM.focus', control);
        await tab.evaluate(`(() => {
            const { activeElement: field } = document;
            field.setSelectionRange(field.value.length, field.value.length);
        })()`);
        await tab.send('Input.insertText', { text: type });
    }

    const deadline = Date.now() + SHOWS_TIMEOUT;
    let found;
    while (!found) {
        if (Date.now() > deadline) throw new Error(`"${shows}" never appeared`);
        await sleep(50);
        [found] = await findNamed(tab, shows);
    }
    await tab.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: found.backendDOMNodeId });
}

/** The one control with this accessible name. */
async function findControl(tab, name) {
    const controls = (await findNamed(tab, name)).filter(({ properties }) =>
        properties?.some((one) => one.name === 'focusable' && one.value.value),
    );
    if (controls.length === 0) throw new Error(`No control named "${name}"`);
    if (controls.length > 1) throw new Error(`${controls.length} controls named "${name}"`);

    return { backendNodeId: controls[0].backendDOMNodeId };
}

/** Everything a screen reader finds with exactly this name, text included. */
async function findNamed(tab, accessibleName) {
    const { root } = await tab.send('DOM.getDocument', { depth: 0 });
    const { nodes } = await tab.send('Accessibility.queryAXTree', {
        backendNodeId: root.backendNodeId,
        accessibleName,
    });
    return nodes.filter(({ ignored }) => !ignored);
}

/** Captures one step for `bin/compare-frames`, given the output folder, step id and manifest. */
async function main([output, step, manifest]) {
    await captureFrames({
        entries: require(manifest)[step],
        output,
        api: process.env.EXPO_PUBLIC_API_URL,
    });
}

if (require.main === module) {
    main(process.argv.slice(2)).catch((failure) => {
        console.error(failure);
        process.exitCode = 1;
    });
}

module.exports = { captureFrames };
