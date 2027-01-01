import { fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { texts } from '@/test-utils/sheet-queries';
import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import {
    answer,
    button,
    choose,
    drop,
    field,
    holdRequestsInEachTest,
    openPad,
    press,
    requests,
    sheetWith,
    strips,
    tab,
    type,
} from './hit-points-test-helpers';

holdRequestsInEachTest();

const STALE = { error: { code: 'stale_version', message: 'The sheet has changed.' } };
/** Brenna after 7 damage, as the app's next read finds her. */
const AFTER_7 = sheetWith({ hit_points: { current: 29, temporary: 0 } }, 1);
/** The pad's warning when the 7 damage is or may be in what the sheet shows. */
const MAY_BE_APPLIED =
    '7 damage may already be applied. The connection dropped. Brenna has 29/44 hit points now, which may include the change.';
const writes = () => requests.filter(({ method }) => method !== 'GET');

/** Sends 7 damage, for the test to answer. */
async function send7() {
    // A phone has no field.
    await press('5 more');
    await press('2 more');
    await press('Apply 7 damage');
}

describe('a change that failed', () => {
    it("shows Rails' sentence and keeps the amount to try again", async () => {
        await openPad();
        await send7();
        await answer(0, 422, { error: { code: 'invalid', message: 'Rails said no.' } });

        expect(strips()).toEqual(["7 damage wasn't applied. Rails said no."]);

        await press('Apply 7 damage');

        expect(strips()).toEqual([]);

        expect(writes()).toHaveLength(2);
    });

    it("says when the player isn't signed in", async () => {
        await openPad();
        await send7();
        await answer(0, 401, { error: { code: 'unauthorized', message: 'No token.' } });

        expect(strips()).toEqual(["7 damage wasn't applied. You're not signed in."]);
    });

    it('can be tried again when the hit points are as they were', async () => {
        await openPad();
        await send7();
        await answer(0, 409, STALE);
        await answer(1, 200, sheetWith({ inspiration: false }, 1));

        expect(strips()).toEqual(['7 damage may not be applied. The sheet had changed.']);

        await press('Apply 7 damage');

        expect(requests[2].body).toEqual({ lock_version: 1, kind: 'damage', amount: 7 });
    });

    it.each([
        ['a lost reply', () => drop(0), MAY_BE_APPLIED],
        [
            'a stale version, which can follow a saved change',
            () => answer(0, 409, STALE),
            MAY_BE_APPLIED.replace('The connection dropped.', 'The sheet had changed.'),
        ],
    ])('is never sent again after %s, once the hit points moved', async (_case, fail, warning) => {
        await openPad();
        await send7();
        await fail();
        await answer(1, 200, AFTER_7);

        expect(strips()).toEqual([`${warning}Dismiss`]);

        expect(button('Dismiss the warning first')).toBeDisabled();

        await choose('Heal');
        await type('3');

        expect(button('Dismiss the warning first')).toBeDisabled();

        await press('Dismiss');

        expect(strips()).toEqual([]);

        expect(button('Heal 3')).toBeEnabled();

        await choose('Damage');

        expect(field()).toHaveDisplayValue('');

        expect(writes()).toHaveLength(1);
    });

    it('stays in doubt when a retry finds that the hit points moved', async () => {
        await openPad();
        await send7();
        await drop(0);
        await drop(1);

        expect(strips()).toEqual(["7 damage may not be applied. The app couldn't check."]);

        await press('Apply 7 damage');
        await answer(2, 200, AFTER_7);

        expect(strips()).toEqual([
            `${MAY_BE_APPLIED.replace('The connection dropped.', 'The sheet had changed.')}Dismiss`,
        ]);

        expect(writes()).toHaveLength(1);
    });

    it('asks about temporary hit points too, which another device could have set', async () => {
        await openPad();
        await choose('Temporary');
        await type('8');
        await press('Set 8 temporary');
        await drop(0);
        await answer(1, 200, sheetWith({ hit_points: { temporary: 8 } }, 1));

        expect(strips()).toEqual([
            '8 temporary hit points may already be set. The connection dropped. Brenna has 31/44 hit points, 8 temporary now, which may include the change.Dismiss',
        ]);

        expect(button('Dismiss the warning first')).toBeDisabled();
    });

    it('keeps its warning, and blocks applying, across 720 and back', async () => {
        await openPad();
        await send7();
        await drop(0);
        await answer(1, 200, AFTER_7);

        for (const width of [390, 820]) {
            await setWindow({ width });

            expect(strips()).toEqual([`${MAY_BE_APPLIED}Dismiss`]);

            expect(button('Dismiss the warning first')).toBeDisabled();
        }
    });

    it('names the lost damage, not the healing that was never sent, and keeps that amount', async () => {
        await openPad();
        await send7();
        await drop(0);
        await drop(1);
        await choose('Heal');
        await type('4');
        await press('Heal 4');
        await answer(2, 200, AFTER_7);

        expect(strips()).toEqual([
            "7 damage may already be applied. The sheet had changed. Brenna has 29/44 hit points now, which may include the change. 4 healing wasn't sent.Dismiss",
        ]);

        await press('Dismiss');

        expect(button('Heal 4')).toBeEnabled();

        await choose('Damage');

        expect(field()).toHaveDisplayValue('');

        expect(writes()).toHaveLength(1);
    });

    it('keeps another amount typed in the same tab since', async () => {
        await openPad();
        await choose('Heal');
        await type('7');
        await press('Heal 7');
        await drop(0);
        await drop(1);
        await type('3');
        await press('Heal 3');
        await answer(2, 200, sheetWith({ hit_points: { current: 38 } }, 1));

        expect(strips()).toEqual([
            "7 healing may already be applied. The sheet had changed. Brenna has 38/44 hit points, 5 temporary now, which may include the change. 3 healing wasn't sent.Dismiss",
        ]);

        await press('Dismiss');

        expect(field()).toHaveDisplayValue('3');
    });

    it('names both changes when two were lost, without saying that both are there', async () => {
        await openPad();
        await send7();
        await drop(0);
        await answer(1, 200, sheetWith());
        await choose('Temporary');
        await type('8');
        await press('Set 8 temporary');
        await drop(2);
        await answer(3, 200, sheetWith({ hit_points: { temporary: 8 } }, 1));

        expect(strips()).toEqual([
            'Some of these may already be saved: 7 damage, 8 temporary hit points. The connection dropped. Brenna has 31/44 hit points, 8 temporary now.Dismiss',
        ]);

        expect(button('Dismiss the warning first')).toBeDisabled();
    });
});

describe('a change that failed after the pad closed', () => {
    /** The strip about hit points, among the sheet's warnings. */
    const onSheet = () =>
        screen
            .queryAllByTestId('warning-strip', { includeHiddenElements: true })
            .filter((strip) => texts(strip).join('').startsWith('7 damage'));
    const pressOpen = () =>
        fireEvent.press(screen.getByRole('button', { name: 'Open hit points' }));

    it.each([390, 820, 1440])(
        'shows once on the sheet, and opens the pad, at %i',
        async (width) => {
            await openPad({}, width);
            await send7();
            await press('Close');

            expect(onSheet()).toEqual([]);

            await drop(0);
            await answer(1, 200, AFTER_7);

            expect(onSheet().map((strip) => texts(strip).join(''))).toEqual([
                `${MAY_BE_APPLIED}Open hit points`,
            ]);

            await pressOpen();

            expect(strips()).toEqual([`${MAY_BE_APPLIED}Dismiss`]);

            expect(button('Dismiss the warning first')).toBeDisabled();

            expect(onSheet()).toHaveLength(1);

            await press('Dismiss');
            await press('Close');

            expect(onSheet()).toEqual([]);

            expect(writes()).toHaveLength(1);
        },
    );

    it('has the amount ready to try again', async () => {
        await openPad();
        await choose('Heal');
        await type('4');
        await press('Heal 4');
        await press('Close');
        await answer(0, 500, {});
        await answer(1, 200, sheetWith());
        await pressOpen();

        expect(tab('Heal')).toBeSelected();

        expect(button('Heal 4')).toBeEnabled();
    });

    it('goes once the player has seen it in the pad', async () => {
        await openPad();
        await send7();
        await press('Close');
        await answer(0, 422, { error: { code: 'invalid', message: 'Rails said no.' } });

        expect(onSheet()).toHaveLength(1);

        await pressOpen();
        await press('Close');

        expect(onSheet()).toEqual([]);
    });

    it('tells screen readers', async () => {
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await openPad();
        await send7();
        await press('Close');
        await answer(0, 422, { error: { code: 'invalid', message: 'Rails said no.' } });

        expect(announce.mock.calls).toContainEqual(["7 damage wasn't applied. Rails said no."]);
    });
});

describe('focus after a failure', () => {
    it('goes into the pad when the warning is dismissed', async () => {
        const page = mockWebPage();
        try {
            await openPad();
            await send7();
            await drop(0);
            await answer(1, 200, AFTER_7);
            // Applying has already put it on the first quick amount.
            page.focusOn('[aria-label="10 more"]');
            await press('Dismiss');

            expect(page.focusedAttribute('aria-label')).toBe('1 more');
        } finally {
            page.restore();
        }
    });
});
