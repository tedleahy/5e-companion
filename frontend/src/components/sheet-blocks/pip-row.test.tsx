import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { PipRow } from './pip-row';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

const pips = () => screen.getAllByTestId('pip', { includeHiddenElements: true });

describe('PipRow', () => {
    it('fills one pip per use left', async () => {
        await render(<PipRow label="Channel divinity" current={1} maximum={3} />);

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
        await render(<PipRow label="Ring" current={3} maximum={4} />);

        expect(pips()[0]).toHaveStyle({ width: 22 });

        await screen.rerender(<PipRow label="Ring" current={3} maximum={5} />);

        expect(pips()[0]).toHaveStyle({ width: 20, height: 22 });
    });

    it('wraps a row too long for its card, with a full hit area between the lines', async () => {
        await render(<PipRow label="Staff" current={3} maximum={8} />);

        expect(screen.getByRole('adjustable', { name: 'Staff' })).toHaveStyle({
            flexWrap: 'wrap',
            maxWidth: '100%',
            columnGap: 4,
            rowGap: 22,
        });
    });

    it('is one adjustable element with its value on native', async () => {
        await render(<PipRow label="Pact magic" current={1} maximum={2} />);
        const row = screen.getByRole('adjustable', { name: 'Pact magic' });

        expect(row).toHaveProp('accessible', true);

        expect(row).toHaveAccessibilityValue({ min: 0, max: 2, now: 1, text: '1 of 2 left' });
    });

    it('is one focusable spinbutton on web, with an outline on keyboard focus', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<PipRow label="Pact magic" current={1} maximum={2} />);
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
        await render(<PipRow label="Pact magic" current={1} maximum={2} />);
        const ring = { boxShadow: `inset 0 0 0 2px ${colors.structural}` };

        await fireEvent(pips()[1], 'responderGrant');

        expect(pips()[1]).toHaveStyle(ring);

        expect(pips()[0]).not.toHaveStyle(ring);

        await fireEvent(pips()[1], 'responderRelease');

        expect(pips()[1]).not.toHaveStyle(ring);
    });

    it('separates the ring from the fill of a full pip, which is the same ink', async () => {
        await render(<PipRow label="Pact magic" current={1} maximum={2} />);

        await fireEvent(pips()[0], 'responderGrant');

        expect(pips()[0]).toHaveStyle({
            backgroundColor: colors.structural,
            boxShadow: `inset 0 0 0 2px ${colors.structural}, inset 0 0 0 4px ${colors.card}`,
        });
    });

    it('drops the ring when scrolling takes the touch', async () => {
        await render(<PipRow label="Pact magic" current={1} maximum={2} />);

        await fireEvent(pips()[0], 'responderGrant');
        await fireEvent(pips()[0], 'responderTerminate');

        expect(StyleSheet.flatten(pips()[0].props.style).boxShadow).toBeUndefined();
    });

    it('answers 44 tall, meeting halfway between pips, and 44 wide for a single pip', async () => {
        await render(<PipRow label="Pact magic" current={1} maximum={2} />);

        expect(pips()[0]).toHaveProp('hitSlop', { top: 11, bottom: 11, left: 2, right: 2 });

        await screen.rerender(<PipRow label="Second wind" current={1} maximum={1} />);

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
        await render(<PipRow label="Uses" current={1} maximum={maximum} />);

        for (const pip of pips()) {
            const { width, height } = StyleSheet.flatten(pip.props.style);
            const area = within(pip).getByTestId('hit-area', { includeHiddenElements: true });
            const { top, right, bottom, left } = StyleSheet.flatten(area.props.style);

            expect(width - left - right).toBe(target);

            expect(height - top - bottom).toBe(44);
        }
    });
});
