/** @jest-environment node */
// cspell:words addmark bsheet castbtn concend dclose dcol dplate dvar facegrid footbar notearea notefoot notestatus
// cspell:words notewrap riso rollconfirm rollnote shead spanel

const { readFileSync } = require('node:fs');
const path = require('node:path');

const { captureMockups, findFrame, withCaptureBrowser } = require('./mockup-frames');

jest.setTimeout(120_000);

const contract = path.resolve(__dirname, '../../contracts/character-sheet');
const PAGE_CHECKS = [
    require.resolve('axe-core/axe.min.js'),
    path.join(__dirname, 'a11y/page-checks.js'),
]
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');

/** Every frame milestone 3 added, by what it draws. Later steps build from these numbers. */
const LIVE_PLAY = {
    'note-failed': ['63', 'd59', 't68'],
    'note-conflict': ['64', 'd60', 't69'],
    'counter-failed': ['65', 'd61', 't70'],
    'save-reminder': ['66', 'd62', 't71'],
    'hp-zero': ['67', 'd63', 't72'],
    'status-zero': ['68', 'd64', 't73'],
    'status-several': ['69', 'd65', 't74'],
    'add-condition': ['70', 'd66', 't75'],
    'compact-status': ['71', 't76', 't77', 't78', 't84'],
    'rest-pools': ['72', 'd67', 't79'],
    'rest-split': ['73', 'd68', 't80'],
    'rest-exhausted': ['74', 'd69', 't81'],
    'rest-changed': ['75', 'd70', 't82'],
    'roll-total': ['76', 'd71', 't83'],
};

/** What a player most needs to tap in each state, which has to be on screen without scrolling. Null for none. */
const MAIN_ACTION = {
    'note-failed': 'Try again',
    'note-conflict': 'Keep my draft',
    'counter-failed': 'Try again',
    'save-reminder': 'Keep Hex',
    'hp-zero': 'Heal 4',
    // Nothing is waiting on the player here. Exhaustion is the last thing they can change.
    'status-zero': 'Raise exhaustion',
    'status-several': 'Count down',
    'add-condition': 'Add Slowed',
    // Some of these have Status open and some don't. 'opens Status from every compact plate' covers them.
    'compact-status': null,
    'rest-pools': 'Roll or enter 2 hit dice',
    'rest-split': 'Take a long rest',
    'rest-exhausted': 'Answer food and drink first',
    'rest-changed': 'Take a short rest',
    'roll-total': 'Use this roll',
};

/** Reads the page. It's text because Jest would rewrite a function defined here. */
const INSPECT = `(async () => {
    /**
     * How far a control's area can go before a scrolling parent cuts it off. That's the parent's sides, and
     * the ends of what it holds, because a player can scroll to anything between them.
     */
    function limitsOf(control) {
        const scroller = control.closest('.bsheet > .body, .spanel > .body, .dcol');
        if (!scroller) return { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
        const { left, right, top, bottom } = scroller.getBoundingClientRect();
        const end = Math.max(...[...scroller.children].map((child) => child.getBoundingClientRect().bottom));
        return {
            left,
            right,
            top: top - scroller.scrollTop,
            bottom: Math.max(bottom, end + parseFloat(getComputedStyle(scroller).paddingBottom)),
        };
    }

    /** Where a control answers: its box, extended by its ::after, which is placed from inside its border. */
    function areaOf(control) {
        const limits = limitsOf(control);
        const box = control.getBoundingClientRect();
        const after = getComputedStyle(control, '::after');
        const border = getComputedStyle(control);
        const reach = (side) =>
            after.position === 'absolute'
                ? Math.max(0, -parseFloat(after[side]) - parseFloat(border['border-' + side + '-width']))
                : 0;
        return {
            name: control.getAttribute('aria-label') ?? control.innerText.split('\\n')[0],
            left: Math.max(limits.left, box.left - reach('left')),
            right: Math.min(limits.right, box.right + reach('right')),
            top: Math.max(limits.top, box.top - reach('top')),
            bottom: Math.min(limits.bottom, box.bottom + reach('bottom')),
        };
    }

    /** Controls that answer across less than 44 without meeting a neighbor there, or that overlap one. */
    function badAreas(root) {
        const areas = [...root.querySelectorAll('button, [role=button], label.prep, input:not([type=checkbox]), textarea')]
            .filter((control) => {
                const { left, right, top, bottom } = control.getBoundingClientRect();
                return !control.disabled && control.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
            })
            .map(areaOf);
        const shared = (a, b, start, end) => Math.min(a[end], b[end]) - Math.max(a[start], b[start]);
        const small = (area, start, end, across, acrossEnd) =>
            area[end] - area[start] < 43.5 &&
            !areas.some((other) => other !== area && Math.abs(shared(area, other, start, end)) < 1.5 && shared(area, other, across, acrossEnd) > 0);
        return areas.flatMap((area, index) => [
            ...(small(area, 'left', 'right', 'top', 'bottom') ? [area.name + ' is narrow'] : []),
            ...(small(area, 'top', 'bottom', 'left', 'right') ? [area.name + ' is short'] : []),
            ...areas.slice(index + 1)
                .filter((other) => shared(area, other, 'left', 'right') > 1 && shared(area, other, 'top', 'bottom') > 1)
                .map((other) => area.name + ' overlaps ' + other.name),
        ]);
    }

    // What's open over the sheet, what this milestone adds to it, or a pushed screen.
    const surface = ['.bsheet, .spanel', '.block:has(.notefoot.roomy)', '.res:has(> .warn)', '.dvar', '.short .dplate', '.riso']
        .map((selector) => document.querySelector(selector))
        .find(Boolean);
    surface.id = 'surface';
    const action = [...surface.querySelectorAll('.footbar button, .castbtn')].at(-1);
    const nameOf = (control) => control.getAttribute('aria-label') ?? control.innerText;
    return {
        text: surface.innerText.split(/\\s+/).join(' '),
        misfits: await window.pageChecks.misfits(),
        // The app's check measures a control's own box, and the gallery extends it with ::after. The plates
        // drawn before this milestone name some controls differently from their text.
        violations: (await window.pageChecks.violations('#surface')).filter(
            ({ rule }) => !['hit-area', 'overlap', 'label-content-name-mismatch'].includes(rule),
        ),
        badAreas: badAreas(surface),
        // Whole, and not under something else, such as a footer.
        onScreen: [...surface.querySelectorAll('button')]
            .filter((control) => {
                const { left, right, top, bottom } = control.getBoundingClientRect();
                const [middle, center] = [(left + right) / 2, (top + bottom) / 2];
                // Just inside each edge too, because a footer can cover only part of a button.
                const points = [
                    [middle, center],
                    [left + 3, center],
                    [right - 3, center],
                    [middle, top + 3],
                    [middle, bottom - 3],
                ];
                return left >= 0 && right <= window.innerWidth && top >= 0 && bottom <= window.innerHeight &&
                    points.every(([x, y]) => control.contains(document.elementFromPoint(x, y)));
            })
            .map(nameOf),
        held: action?.disabled ?? false,
        heldControls: [...surface.querySelectorAll('button:disabled')].map(nameOf),
        waysToStatus: [...document.querySelectorAll('.shead .addmark')].filter((control) => {
            const { left, right, top, bottom } = control.getBoundingClientRect();
            return right > left && left >= 0 && right <= window.innerWidth && top >= 0 && bottom <= window.innerHeight;
        }).length,
    };
})()`;

/** The older frames this milestone redrew, where a test can tell. */
const CHANGED = {
    'rest-short': ['12', 'd10', 't12'],
    'status-brenna': ['48', 'd45', 't48'],
    'roll-table': ['56', 'd52', 't55'],
    'roll-app': ['57', 'd53', 't56'],
};

/** What each frame shows, and what a player couldn't use in it, by frame number. */
let drawn;

beforeAll(async () => {
    const frames = [
        ...Object.values(LIVE_PLAY).flat(),
        ...CHANGED['rest-short'],
        ...CHANGED['roll-app'],
    ];
    drawn = await useFrames(frames, `${PAGE_CHECKS}\n${INSPECT}`);
});

/** Opens frames one at a time, runs a script in each, and returns what it gave by frame number. */
async function useFrames(frames, script) {
    const results = {};
    await withCaptureBrowser((tab) =>
        captureMockups(
            tab,
            frames.map((frame) => ({ mockup: 'character-sheet', frame })),
            {
                save: async ({ frame }) => {
                    results[frame] = await tab.evaluate(script);
                },
            },
        ),
    );
    return results;
}

/** The same result for each frame, to compare with what `useFrames` returns. */
function eachOf(frames, result) {
    return Object.fromEntries(frames.map((frame) => [frame, result]));
}

/** The contract's example with this name. */
function example(file, name) {
    const examples = JSON.parse(readFileSync(path.join(contract, `writes/${file}.json`), 'utf8'));
    return examples.find((candidate) => candidate.name === name);
}

/** Every line of a rest preview, as the screen words it. */
function linesOf({ changes, ends, unchanged }) {
    return [
        ...changes.flatMap(({ name, detail, before, after }) => [
            `${name} ${detail}`,
            `${before} → ${after}`,
        ]),
        ...ends.map(({ name, detail }) => `${name} ${detail} Ends`),
        ...unchanged.map(({ name, detail, current, maximum }) =>
            current === null
                ? `${name} ${detail} Active`
                : `${name} ${detail} ${current} of ${maximum}`,
        ),
    ].map((line) => line.replaceAll("'", '’'));
}

it.each([
    ['note-failed', ['Not saved. Your text is kept here.', 'Try again']],
    [
        'note-conflict',
        ['changed on another device', 'Saving is paused', 'Use the newer note', 'Keep my draft'],
    ],
    ['counter-failed', ['wasn’t saved', '1 of 2 is still left', 'Try again']],
    ['save-reminder', ['DC 10.', 'Roll at the table.', 'Keep Hex', 'End concentration']],
    [
        'hp-zero',
        [
            'Brenna is at 0 hit points.',
            'Unconscious was added',
            'Hex ended',
            'Hex doesn’t come back',
        ],
    ],
    ['status-zero', ['Unconscious Stays until hit points rise above 0']],
    [
        'status-several',
        [
            'Poisoned 2 rounds left Count down',
            'Remove Poisoned Poisoned Giant spider, until a long rest Slowed Until any rest',
        ],
    ],
    ['add-condition', ['Name', 'By hand Rounds Any rest Long rest', 'Add Slowed']],
    ['rest-pools', ['Wizard d6 3 of 5 left', 'Rogue d8 2 of 2 left', 'Rolled 4', '12 → 25']],
    ['rest-changed', ['The sheet changed while this was open.', 'Was 4 → 2 3 → 1']],
])('says what happened and what can be done in %s', (state, lines) => {
    for (const frame of LIVE_PLAY[state]) {
        const missing = lines.filter((line) => !drawn[frame].text.includes(line));
        expect([frame, missing]).toEqual([frame, []]);
    }
});

it('never offers to roll or record a save', () => {
    for (const frame of LIVE_PLAY['save-reminder']) {
        expect(drawn[frame].text).not.toMatch(/Roll d20|Kept|Lost/);
    }
});

it('holds only the condition the hit points added', () => {
    for (const frame of LIVE_PLAY['status-zero']) {
        expect([frame, drawn[frame].heldControls]).toEqual([frame, ['Unconscious']]);
    }
});

it('moves a recovered die only where one can go', () => {
    for (const frame of LIVE_PLAY['rest-split']) {
        expect([frame, drawn[frame].heldControls]).toEqual([
            frame,
            ['Recover one more of Rogue hit dice', 'Recover one less of Wizard hit dice'],
        ]);
    }
});

it('stops at the hit dice that are left', () => {
    for (const frame of LIVE_PLAY['rest-pools']) {
        expect([frame, drawn[frame].heldControls]).toEqual([
            frame,
            ['One more', 'Roll or enter 2 hit dice'],
        ]);
    }
});

it('opens Status from every compact plate', () => {
    // Four phone plates, one plate in each short window, and two at double text size.
    expect(LIVE_PLAY['compact-status'].map((frame) => drawn[frame].waysToStatus)).toEqual([
        4, 1, 1, 1, 2,
    ]);
});

it('adds its frames after the old ones, so no number moves', () => {
    const last = ['62', 'd58', 't67'].map(
        (frame) => findFrame({ mockup: 'character-sheet', frame }).id,
    );

    expect(last).toEqual(['sheet-sparse', 'd-sheet-sparse', 't-short-fighter']);
});

it.each([
    ['rest-split', 'the default split restores the largest dice first'],
    ['rest-exhausted', 'an exhausted character is asked about food and drink'],
])('draws %s with every line of the contract', (state, name) => {
    const lines = linesOf(example('rest', name).preview);

    for (const frame of LIVE_PLAY[state]) {
        const missing = lines.filter((line) => !drawn[frame].text.includes(line));
        expect([frame, missing]).toEqual([frame, []]);
    }
});

it('draws a changed preview from the staged roll, with one die fewer', () => {
    const { preview } = example('rest', 'a staged roll of 6 and 5 heals to the maximum');
    const { given } = example('rest', 'a change since the preview refuses the rest');
    const left = given.resources['brenna-res-hit-dice'].current;
    const changes = preview.changes.map((change) =>
        change.kind === 'hit_dice' ? { ...change, before: left, after: left - 2 } : change,
    );
    const lines = linesOf({ ...preview, changes });

    for (const frame of LIVE_PLAY['rest-changed']) {
        const missing = lines.filter((line) => !drawn[frame].text.includes(line));
        expect([frame, missing]).toEqual([frame, []]);

        expect(drawn[frame].held).toBe(false);
    }
});

it('holds the rest while something is still missing', () => {
    const waiting = ['rest-pools', 'rest-exhausted'].flatMap((state) => LIVE_PLAY[state]);

    for (const frame of [...waiting, ...CHANGED['rest-short']]) {
        expect([frame, drawn[frame].held]).toEqual([frame, true]);
    }
});

it('says the roll only takes effect with the rest', () => {
    const { request } = example('rest', 'five dice are entered as one total');
    const [{ total }] = request.body.hit_dice;

    for (const frame of LIVE_PLAY['roll-total']) {
        expect(drawn[frame].text).toContain(`${total} + 15 = 42`);

        expect(drawn[frame].text).toContain('Heals 42 when you take the short rest.');
    }

    for (const frame of CHANGED['roll-app']) {
        expect(drawn[frame].text).toContain('Heals 13 when you take the short rest.');
    }

    for (const frame of [...LIVE_PLAY['roll-total'], ...CHANGED['roll-app']]) {
        expect(drawn[frame].text).toContain('Use this roll');

        expect(drawn[frame].text).not.toMatch(/restore/i);
    }
});

it('reads a manual roll the same way once its last die is entered', async () => {
    const frames = CHANGED['roll-table'];
    const rolls = await useFrames(
        frames,
        `(() => {
            const roll = document.querySelector('.roll');
            const button = roll.querySelector('.rollconfirm');
            const before = [button.innerText, button.disabled];
            [...roll.querySelectorAll('.facegrid button')].find((face) => face.innerText === '6').click();
            return { before, after: [button.innerText, button.disabled], note: roll.querySelector('.rollnote').innerText };
        })()`,
    );

    expect(rolls).toEqual(
        eachOf(frames, {
            before: ['Enter both dice', true],
            after: ['Use this roll', false],
            note: expect.stringContaining('when you take the short rest.'),
        }),
    );
});

it('puts End concentration with the spell it ends in Status', async () => {
    const frames = CHANGED['status-brenna'];
    const blocks = await useFrames(frames, `document.querySelector('.concend').innerText`);

    expect(blocks).toEqual(
        eachOf(frames, expect.stringMatching(/^Concentrating on Hex\.[^]*End concentration$/)),
    );
});

it('takes a phone sheet away when it closes, and brings it back', async () => {
    const frames = ['save-reminder', 'hp-zero', 'status-zero', 'status-several', 'roll-total'].map(
        (state) => LIVE_PLAY[state][0],
    );
    const shown = await useFrames(
        frames,
        `(() => {
            const sheet = document.querySelector('.bsheet');
            const isShown = () => sheet.getClientRects().length > 0;
            const open = isShown();
            sheet.querySelector('.menuitem.close').click();
            const closed = isShown();
            document.activeElement.click();
            return [open, closed, isShown()];
        })()`,
    );

    expect(shown).toEqual(eachOf(frames, [true, false, true]));
});

it('never calls a failed or clashing note saved, however much is typed', async () => {
    const frames = [...LIVE_PLAY['note-failed'], ...LIVE_PLAY['note-conflict']];
    // The gallery's other notes read Saved 900 milliseconds after the last key.
    const statuses = await useFrames(
        frames,
        `(async () => {
            const note = document.querySelector('[data-part=brenna-notes] .notearea');
            const status = note.closest('.notewrap').querySelector('.notestatus');
            const before = status.innerText;
            note.focus();
            note.value += ' More.';
            note.dispatchEvent(new Event('input', { bubbles: true }));
            await new Promise((resolve) => setTimeout(resolve, 1000));
            note.blur();
            return [before, status.innerText];
        })()`,
    );
    const failed = 'Not saved. Your text is kept here.';
    const paused = 'Kept on this device until you choose.';

    expect(statuses).toEqual({
        ...eachOf(LIVE_PLAY['note-failed'], [failed, failed]),
        ...eachOf(LIVE_PLAY['note-conflict'], [paused, paused]),
    });
});

it('keeps focus out of the column under a side panel until it closes', async () => {
    const frames = ['t77', 't78', 'd62', 't71', 'd69', 't81'];
    const reached = await useFrames(
        frames,
        `(() => {
            const canFocus = (column) => {
                const control = [...document.querySelectorAll(column + ' :is(button, [tabindex="0"])')]
                    .find((candidate) => candidate.getClientRects().length > 0);
                control.focus();
                return document.activeElement === control;
            };
            const open = [canFocus('.dcol:first-child'), canFocus('.dcol:last-child')];
            document.querySelector('.spanel .dclose').click();
            return [...open, canFocus('.dcol:last-child')];
        })()`,
    );

    expect(reached).toEqual(eachOf(frames, [true, false, true]));
});

it('keeps every new frame usable: inside its width, easy to tap and its main action on screen', () => {
    for (const [state, frames] of Object.entries(LIVE_PLAY)) {
        const action = MAIN_ACTION[state];
        for (const frame of frames) {
            const { misfits, violations, badAreas, onScreen } = drawn[frame];
            expect({ frame, misfits, violations, badAreas, onScreen }).toEqual({
                frame,
                misfits: [],
                violations: [],
                badAreas: [],
                onScreen: expect.arrayContaining(action === null ? [] : [action]),
            });
        }
    }
});
