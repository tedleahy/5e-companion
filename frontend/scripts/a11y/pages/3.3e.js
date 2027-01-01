const brenna = require('../../../../contracts/character-sheet/brenna.json');
const examples = require('../../../../contracts/character-sheet/writes/hit-points.json');
const { ALL_WIDTHS, NARROWEST } = require('../widths');

const VITALS = '[data-plate-control="hit-points"]';
const OPEN = { selector: VITALS, waitFor: '[role="tablist"][aria-label="Hit point pad"]' };
const add = (amount, shows) => ({ selector: `[aria-label="${amount} more"]`, shows });
const APPLY = 'div:has(> [aria-label="1 more"]) ~ button';
const TAKE_10 = [OPEN, add(10, 'Apply 10 damage')];

/** Brenna's sheet after a change from the shared examples, given the start of its name. */
function sheetAfter(name) {
    const { changes } = examples.find((example) => example.name.startsWith(name)).response;
    const { hit_points, concentration = brenna.concentration, conditions = [] } = changes;
    return {
        ...brenna,
        hit_points: { ...brenna.hit_points, ...hit_points },
        concentration,
        conditions,
        lock_version: brenna.lock_version + 1,
    };
}

const DAMAGED = sheetAfter('damage takes');
const AT_ZERO = sheetAfter('damage to 0');

/** Answers the sheet as usual, and a change to the hit points like this. */
const answerChangeWith = (answer) => async (url) =>
    url.pathname.endsWith('/hit_points') ? answer() : { status: 200, body: brenna };
const failed = () => ({ status: 500, body: { error: { code: 'error', message: 'Failed' } } });

/** Long enough to close the pad before the reply, in milliseconds. */
const SAVING_TIME = 1500;
async function failLater() {
    await new Promise((resolve) => setTimeout(resolve, SAVING_TIME));
    return failed();
}

/** Fails a change that was saved, so the sheet read after it has other hit points. */
function loseReply() {
    let saved = false;
    return ({ pathname }) => {
        if (pathname.endsWith('/hit_points')) {
            saved = true;
            return failed();
        }
        const body = saved ? DAMAGED : brenna;
        // The next width starts again.
        saved = false;
        return { status: 200, body };
    };
}

/** The hit point pad open from the plate, checking only the pad. */
const openPad = (name, page) => ({
    name: `hit point pad ${name}`,
    route: '/characters/brenna',
    shows: 'Pact magic',
    reply: () => ({ status: 200, body: brenna }),
    click: OPEN,
    fits: true,
    ...page,
});

const ON_A_PHONE = {
    widths: [360, 390],
    pinned: {
        height: 812,
        selector: 'dialog',
        waitFor: '[data-testid="bottom-sheet"]',
    },
};
const IN_THE_SIDE_PANEL = {
    widths: ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet),
    pinned: {
        height: 900,
        selector: '[role="dialog"]',
        waitFor: '[role="dialog"] [data-testid="surface-body"]',
    },
};

module.exports = [
    ...[
        ['on a phone', ON_A_PHONE],
        ['in the side panel', IN_THE_SIDE_PANEL],
    ].flatMap(([place, page]) => [
        openPad(place, page),
        openPad(`${place}, with the save reminder`, {
            ...page,
            reply: answerChangeWith(() => ({ status: 200, body: DAMAGED })),
            click: [...TAKE_10, { selector: APPLY, shows: 'Keep Hex' }],
        }),
        openPad(`${place}, at 0`, {
            ...page,
            reply: answerChangeWith(() => ({ status: 200, body: AT_ZERO })),
            click: [...TAKE_10, { selector: APPLY, shows: 'Brenna is at 0 hit points.' }],
        }),
        openPad(`${place}, after a change that may be saved`, {
            ...page,
            reply: loseReply(),
            click: [...TAKE_10, { selector: APPLY, shows: 'Dismiss the warning first' }],
        }),
    ]),
    openPad('closed before its save failed', {
        reply: answerChangeWith(failLater),
        widths: [360, NARROWEST.tablet, 1440],
        click: [
            ...TAKE_10,
            { selector: APPLY, shows: 'Saving' },
            {
                selector:
                    ':is(dialog, [role="dialog"]) [aria-label="Close"], dialog button:last-of-type',
                waitFor: 'body:not(:has(dialog, [role="dialog"])) [role="alert"]',
            },
        ],
    }),
];
