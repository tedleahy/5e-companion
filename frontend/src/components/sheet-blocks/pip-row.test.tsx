import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { PipRow } from './pip-row';

beforeEach(() => {
    onChange.mockClear();
    return setFontScale(1);
});

afterEach(() => {
    jest.restoreAllMocks();
});

const onChange = jest.fn();

const pips = () => screen.getAllByTestId('pip', { includeHiddenElements: true });

/** A touch some way from where the finger went down. */
const at = (x = 0, y = 0) => ({
    nativeEvent: { pageX: 100 + x, pageY: 100 + y, locationX: 10, locationY: 11 },
});

/** Touches a pip and lifts the finger, after sliding it there. */
async function tap(index: number, slide = at()) {
    await fireEvent(pips()[index], 'responderGrant', at());
    await fireEvent(pips()[index], 'responderMove', slide);
    await fireEvent(pips()[index], 'responderRelease', slide);
}

describe('PipRow', () => {
    it('fills one pip per use left', async () => {
        await render(
            <PipRow onChange={onChange} label="Channel divinity" current={1} maximum={3} />,
        );

        expect(pips()).toHaveLength(3);

        expect(pips()[0]).toHaveStyle({
            width: 22,
            height: 22,
            backgroundColor: colors.structural,
        });

        expect(pips()[1]).toHaveStyle({ backgroundColor: colors.track });

        expect(pips()[2]).toHaveStyle({ backgroundColor: colors.track });
    });

    it('narrows the pips from five up', async () => {
        await render(<PipRow onChange={onChange} label="Ring" current={3} maximum={4} />);

        expect(pips()[0]).toHaveStyle({ width: 22 });

        await screen.rerender(<PipRow onChange={onChange} label="Ring" current={3} maximum={5} />);

        expect(pips()[0]).toHaveStyle({ width: 20, height: 22 });
    });

    it('wraps a row too long for its card, with a full hit area between the lines', async () => {
        await render(<PipRow onChange={onChange} label="Staff" current={3} maximum={8} />);

        expect(screen.getByRole('adjustable', { name: 'Staff' })).toHaveStyle({
            flexWrap: 'wrap',
            maxWidth: '100%',
            columnGap: 4,
            rowGap: 22,
        });
    });

    it('is one adjustable element with its value on native', async () => {
        await render(<PipRow onChange={onChange} label="Pact magic" current={1} maximum={2} />);
        const row = screen.getByRole('adjustable', { name: 'Pact magic' });

        expect(row).toHaveProp('accessible', true);

        expect(row).toHaveAccessibilityValue({ min: 0, max: 2, now: 1, text: '1 of 2 left' });
    });

    it('is one focusable spinbutton on web, with an outline on keyboard focus', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<PipRow onChange={onChange} label="Pact magic" current={1} maximum={2} />);
        const row = screen.getByRole('spinbutton', { name: 'Pact magic' });

        expect(row).toHaveProp('tabIndex', 0);

        expect(row).toHaveAccessibilityValue({ text: '1 of 2 left' });

        for (const pip of pips()) expect(pip.props.tabIndex).toBeUndefined();

        await fireEvent(row, 'focus', { currentTarget: { matches: () => true } });

        expect(row).toHaveStyle({ outlineWidth: 2, outlineColor: colors.structural });

        await fireEvent(row, 'blur');

        expect(row).not.toHaveStyle({ outlineWidth: 2 });
    });

    it('rings a pip while it is touched', async () => {
        await render(<PipRow onChange={onChange} label="Pact magic" current={1} maximum={2} />);
        const ring = { boxShadow: `inset 0 0 0 2px ${colors.structural}` };

        await fireEvent(pips()[1], 'responderGrant', at());

        expect(pips()[1]).toHaveStyle(ring);

        expect(pips()[0]).not.toHaveStyle(ring);

        await fireEvent(pips()[1], 'responderRelease', at());

        expect(pips()[1]).not.toHaveStyle(ring);
    });

    it('separates the ring from the fill of a full pip, which is the same ink', async () => {
        await render(<PipRow onChange={onChange} label="Pact magic" current={1} maximum={2} />);

        await fireEvent(pips()[0], 'responderGrant', at());

        expect(pips()[0]).toHaveStyle({
            backgroundColor: colors.structural,
            boxShadow: `inset 0 0 0 2px ${colors.structural}, inset 0 0 0 4px ${colors.card}`,
        });
    });

    it('drops the ring when scrolling takes the touch', async () => {
        await render(<PipRow onChange={onChange} label="Pact magic" current={1} maximum={2} />);

        await fireEvent(pips()[0], 'responderGrant', at());
        await fireEvent(pips()[0], 'responderTerminate', at());

        expect(StyleSheet.flatten(pips()[0].props.style).boxShadow).toBeUndefined();
    });

    it('answers 44 tall, meeting halfway between pips, and 44 wide for a single pip', async () => {
        await render(<PipRow onChange={onChange} label="Pact magic" current={1} maximum={2} />);

        expect(pips()[0]).toHaveProp('hitSlop', { top: 11, bottom: 11, left: 2, right: 2 });

        await screen.rerender(
            <PipRow onChange={onChange} label="Second wind" current={1} maximum={1} />,
        );

        expect(pips()[0]).toHaveProp('hitSlop', { top: 11, bottom: 11, left: 11, right: 11 });
    });

    // The accessibility check measures the whole row, so it can't see one pip's target.
    it.each([
        [1, 44],
        [4, 26],
        [5, 24],
        [8, 24],
    ])('gives each of %i pips a target %i wide and 44 tall on web', async (maximum, target) => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<PipRow onChange={onChange} label="Uses" current={1} maximum={maximum} />);

        for (const pip of pips()) {
            const { width, height } = StyleSheet.flatten(pip.props.style);
            const area = within(pip).getByTestId('hit-area', { includeHiddenElements: true });
            const { top, right, bottom, left } = StyleSheet.flatten(area.props.style);

            expect(width - left - right).toBe(target);

            expect(height - top - bottom).toBe(44);
        }
    });

    it('spends one from any filled pip, and restores one from any empty one', async () => {
        await render(<PipRow onChange={onChange} label="Ring" current={3} maximum={5} />);
        for (const index of [0, 2, 3, 4]) await tap(index);

        expect(onChange.mock.calls).toEqual([[2], [2], [4], [4]]);
    });

    it('does nothing when the finger slides off the pip, and drops its ring', async () => {
        await render(<PipRow onChange={onChange} label="Ring" current={3} maximum={5} />);
        await tap(0, at(40));
        await tap(0, at(0, 40));

        expect(onChange).not.toHaveBeenCalled();

        // 18 points from its center is on the next pip, which is 24 points along.
        await tap(0, at(18));

        expect(onChange).not.toHaveBeenCalled();

        await tap(0, at(6, 6));

        expect(onChange.mock.calls).toEqual([[2]]);

        await fireEvent(pips()[0], 'responderGrant', at());
        await fireEvent(pips()[0], 'responderMove', at(40));

        expect(StyleSheet.flatten(pips()[0].props.style).boxShadow).toBeUndefined();
    });

    it('does nothing when the finger lifts off the pip without a move first', async () => {
        await render(<PipRow onChange={onChange} label="Ring" current={3} maximum={5} />);
        await fireEvent(pips()[0], 'responderGrant', at());
        await fireEvent(pips()[0], 'responderRelease', at(18));

        expect(onChange).not.toHaveBeenCalled();
    });

    it('still counts a tap at the edge of a pip when the finger wobbles', async () => {
        await render(<PipRow onChange={onChange} label="Ring" current={3} maximum={5} />);
        const edge = { pageX: 100, pageY: 100, locationX: 21, locationY: 11 };
        await fireEvent(pips()[0], 'responderGrant', { nativeEvent: edge });
        await fireEvent(pips()[0], 'responderRelease', { nativeEvent: { ...edge, pageX: 104 } });

        expect(onChange.mock.calls).toEqual([[2]]);
    });

    describe('from the keyboard', () => {
        const press = async (key: string, modifiers = {}) => {
            const preventDefault = jest.fn();
            await fireEvent(screen.getByRole('spinbutton'), 'keyDown', {
                nativeEvent: { key, ...modifiers },
                key,
                ...modifiers,
                preventDefault,
            });
            return preventDefault.mock.calls.length > 0;
        };

        beforeEach(async () => {
            jest.replaceProperty(Platform, 'OS', 'web');
            await render(<PipRow onChange={onChange} label="Ring" current={3} maximum={5} />);
        });

        it.each([
            ['ArrowDown', 2],
            ['ArrowLeft', 2],
            ['ArrowUp', 4],
            ['ArrowRight', 4],
            ['Home', 0],
            ['End', 5],
        ])('%s makes it %i, and does not scroll the page', async (key, count) => {
            expect(await press(key)).toBe(true);

            expect(onChange.mock.calls).toEqual([[count]]);
        });

        it.each([
            ['Tab', {}],
            ['ArrowLeft', { altKey: true }],
            ['ArrowLeft', { metaKey: true }],
            ['Home', { ctrlKey: true }],
        ])('leaves %s with %j to the browser', async (key, modifiers) => {
            expect(await press(key, modifiers)).toBe(false);

            expect(onChange).not.toHaveBeenCalled();
        });

        it('sends nothing past either end', async () => {
            await screen.rerender(
                <PipRow onChange={onChange} label="Ring" current={0} maximum={5} />,
            );
            await press('ArrowDown');
            await press('Home');
            await screen.rerender(
                <PipRow onChange={onChange} label="Ring" current={5} maximum={5} />,
            );
            await press('ArrowUp');

            expect(await press('End')).toBe(true);

            expect(onChange).not.toHaveBeenCalled();
        });
    });

    it("answers a screen reader's swipes on native, up to either end", async () => {
        await render(<PipRow onChange={onChange} label="Ring" current={4} maximum={5} />);
        const row = screen.getByRole('adjustable');
        const swipe = (actionName: string) =>
            fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName } });

        expect(row.props.accessibilityActions).toEqual([
            { name: 'increment' },
            { name: 'decrement' },
        ]);

        await swipe('increment');
        await swipe('decrement');

        expect(onChange.mock.calls).toEqual([[5], [3]]);

        await screen.rerender(<PipRow onChange={onChange} label="Ring" current={5} maximum={5} />);
        await swipe('increment');

        expect(onChange).toHaveBeenCalledTimes(2);
    });
});
