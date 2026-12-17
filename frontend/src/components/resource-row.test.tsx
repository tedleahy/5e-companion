import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { PipRow, ResourceRow } from './resource-row';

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

describe('ResourceRow', () => {
    it('shows the name, summary and pips', async () => {
        await render(
            <ResourceRow name="Hit dice" summary="d10, long rest" current={8} maximum={8} />,
        );

        expect(screen.getByText('Hit dice')).toBeOnTheScreen();

        expect(screen.getByText('d10, long rest')).toHaveStyle({ color: colors.dim });

        expect(pips()).toHaveLength(8);
    });

    it('shows a count between minus and plus for more than eight', async () => {
        await render(
            <ResourceRow name="Lay on hands" summary="Long rest" current={12} maximum={15} />,
        );

        expect(screen.queryByTestId('pip', { includeHiddenElements: true })).toBeNull();

        expect(screen.getByText('12/15')).toBeOnTheScreen();

        const [spend, restore] = screen.getAllByRole('button');

        expect(spend).toHaveAccessibleName('Spend 1 from Lay on hands');

        expect(spend).toHaveTextContent('\u2212');

        expect(restore).toHaveAccessibleName('Restore 1 to Lay on hands');

        expect(restore).toHaveTextContent('+');

        // In this order, so the count is between them.
        expect(screen.getByTestId('pool')).toHaveTextContent('\u221212/15+');
    });

    it('draws a rule above it only when asked', async () => {
        const row = <ResourceRow name="Luck" summary="Short rest" current={1} maximum={1} />;
        await render(row);

        expect(screen.getByTestId('resource-row')).not.toHaveStyle({ borderTopWidth: 1.5 });

        await screen.rerender(
            <ResourceRow name="Luck" summary="Short rest" current={1} maximum={1} ruled />,
        );

        expect(screen.getByTestId('resource-row')).toHaveStyle({
            borderTopWidth: 1.5,
            borderTopColor: colors.rule,
        });
    });

    it('puts the pips under the text when text is enlarged past 1.3', async () => {
        await setFontScale(1.3);
        await render(<ResourceRow name="Hit dice" summary="d10" current={8} maximum={8} />);

        expect(screen.getByTestId('resource-row')).toHaveStyle({ flexDirection: 'row' });

        await setFontScale(2);

        expect(screen.getByTestId('resource-row')).toHaveStyle({ flexDirection: 'column' });
    });
});
