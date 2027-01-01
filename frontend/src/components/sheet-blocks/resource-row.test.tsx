import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { texts } from '@/test-utils/sheet-queries';
import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { ResourceRow } from './resource-row';

beforeEach(() => {
    onChange.mockClear();
    return setFontScale(1);
});

afterEach(() => {
    jest.restoreAllMocks();
});

const onChange = jest.fn();

const pips = () => screen.getAllByTestId('pip', { includeHiddenElements: true });

describe('ResourceRow', () => {
    it('shows the name, summary and pips', async () => {
        await render(
            <ResourceRow
                onChange={onChange}
                name="Hit dice"
                summary="d10, long rest"
                current={8}
                maximum={8}
            />,
        );

        expect(screen.getByText('Hit dice')).toBeOnTheScreen();

        expect(screen.getByText('d10, long rest')).toHaveStyle({ color: colors.dim });

        expect(pips()).toHaveLength(8);
    });

    it('shows a count between minus and plus for more than eight', async () => {
        await render(
            <ResourceRow
                onChange={onChange}
                name="Lay on hands"
                summary="Long rest"
                current={12}
                maximum={15}
            />,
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

    it.each([
        { current: 12, maximum: 15, changes: [[11], [13]], disabled: [false, false] },
        { current: 0, maximum: 15, changes: [[1]], disabled: [true, false] },
        { current: 15, maximum: 15, changes: [[14]], disabled: [false, true] },
        { current: 15, maximum: null, changes: [[14], [16]], disabled: [false, false] },
    ])(
        'steps $current of $maximum by one, and stops at either end',
        async ({ current, maximum, changes, disabled }) => {
            await render(
                <ResourceRow
                    onChange={onChange}
                    name="Lay on hands"
                    summary="Long rest"
                    current={current}
                    maximum={maximum}
                />,
            );
            const steps = screen.getAllByRole('button');
            for (const step of steps) await fireEvent.press(step);

            expect(onChange.mock.calls).toEqual(changes);

            // Still focusable, so a keyboard that gets to the end doesn't lose its place.
            expect(steps.map(({ props }) => props.accessibilityState.disabled)).toEqual(disabled);

            for (const step of steps) expect(step).toHaveProp('focusable', true);

            const [spend] = steps;
            expect(spend).toHaveStyle({
                borderColor: disabled[0] ? colors.rule : colors.structural,
            });
        },
    );

    it('keeps the uses left spendable when the maximum is unknown', async () => {
        await render(
            <ResourceRow
                onChange={onChange}
                name="Lucky coin"
                summary="By hand"
                current={2}
                maximum={null}
            />,
        );

        expect(screen.queryByTestId('pip', { includeHiddenElements: true })).toBeNull();

        expect(screen.getByTestId('pool')).toHaveTextContent('\u22122/?+');

        expect(screen.getByLabelText('2 left, maximum unknown')).toBeOnTheScreen();

        expect(screen.getAllByRole('button')).toHaveLength(2);
    });

    it('shows an infinity sign and nothing to spend when unlimited', async () => {
        await render(
            <ResourceRow
                onChange={onChange}
                name="Rage"
                summary="Long rest"
                current={6}
                maximum={null}
                unlimited
            />,
        );

        expect(screen.getByTestId('resource-row')).toHaveTextContent('RageLong rest∞');

        expect(screen.getByLabelText('Unlimited')).toBeOnTheScreen();

        expect(screen.queryByTestId('pip', { includeHiddenElements: true })).toBeNull();

        expect(screen.queryByRole('button')).toBeNull();
    });

    // The web ignores a label on an element with no role, so there the words are hidden text.
    it.each([
        ['2 left, maximum unknown', '2/?', false],
        ['Unlimited', '∞', true],
    ])('says "%s" instead of the symbol on web', async (spoken, shown, unlimited) => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(
            <ResourceRow
                onChange={onChange}
                name="Rage"
                summary="Long rest"
                current={2}
                maximum={null}
                unlimited={unlimited}
            />,
        );

        expect(screen.getByText(spoken)).toBeOnTheScreen();

        expect(screen.queryByText(shown)).toBeNull();

        expect(screen.getByText(shown, { includeHiddenElements: true })).toBeOnTheScreen();
    });

    it('draws a rule above it only when asked', async () => {
        const row = (
            <ResourceRow
                onChange={onChange}
                name="Luck"
                summary="Short rest"
                current={1}
                maximum={1}
            />
        );
        await render(row);

        expect(screen.getByTestId('resource-row')).not.toHaveStyle({ borderTopWidth: 1.5 });

        await screen.rerender(
            <ResourceRow
                onChange={onChange}
                name="Luck"
                summary="Short rest"
                current={1}
                maximum={1}
                ruled
            />,
        );

        expect(screen.getByTestId('resource-row')).toHaveStyle({
            borderTopWidth: 1.5,
            borderTopColor: colors.rule,
        });
    });

    it('puts the pips under the text when text is enlarged past 1.3', async () => {
        await setFontScale(1.3);
        await render(
            <ResourceRow
                onChange={onChange}
                name="Hit dice"
                summary="d10"
                current={8}
                maximum={8}
            />,
        );

        expect(screen.getByTestId('resource-line')).toHaveStyle({ flexDirection: 'row' });

        await setFontScale(2);

        expect(screen.getByTestId('resource-line')).toHaveStyle({ flexDirection: 'column' });
    });

    // How wide each name's longest word is in the bold font at 13.5 points, from its glyph widths.
    it.each([
        ['Staff of the woodlands', 71.1],
        ['Divine intervention', 81],
        ['Mummy warlock', 51.6],
    ])('keeps room for the longest word of "%s", or wraps the pips', async (name, wordWidth) => {
        await render(
            <ResourceRow
                onChange={onChange}
                name={name}
                summary="Long rest"
                current={5}
                maximum={8}
            />,
        );
        const reserved = () =>
            StyleSheet.flatten(screen.getByTestId('resource-text').props.style).flexBasis;

        expect(screen.getByTestId('resource-line')).toHaveStyle({ flexWrap: 'wrap' });

        expect(reserved()).toBeGreaterThanOrEqual(wordWidth);

        // Android ignores the reserved width of a child that can also shrink.
        expect(screen.getByTestId('resource-text')).toHaveStyle({ flexGrow: 1, flexShrink: 0 });

        // Any more would wrap the pips when there's plenty of room.
        expect(reserved()).toBeLessThan(wordWidth * 1.25);

        await setFontScale(1.3);

        expect(reserved()).toBeGreaterThanOrEqual(wordWidth * 1.3);
    });

    it('puts the summary on its own line under the name and pips when asked', async () => {
        await render(
            <ResourceRow
                onChange={onChange}
                name="Two slots"
                summary="Short rest"
                current={1}
                maximum={2}
                summaryBelow
            />,
        );
        const line = screen.getByTestId('resource-line');

        expect(texts(line)).toEqual(['Two slots']);

        expect(within(line).getByRole('adjustable', { name: 'Two slots' })).toBeOnTheScreen();

        // Pips that don't fit beside the name go under it instead of squeezing it.
        expect(line).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });

        // Android ignores the name's own width if it can also shrink, and squeezes it instead.
        expect(within(line).getByText('Two slots')).toHaveStyle({ flexShrink: 0 });

        // Above the summary, so presses just below a pip still reach it.
        expect(line).toHaveStyle({ zIndex: 1 });

        expect(texts(screen.getByTestId('resource-row'))).toEqual(['Two slots', 'Short rest']);

        expect(screen.getByText('Short rest')).toHaveStyle({ color: colors.dim });

        // Enlarged text needs the pips' width too, so they go last as in any other row.
        await setFontScale(2);

        expect(texts(line)).toEqual(['Two slots', 'Short rest']);

        expect(line).toHaveStyle({ flexDirection: 'column' });
    });

    it.each([
        ['pips', 2, 'adjustable', 'Two slots'],
        ['minus and plus', 12, 'button', 'Spend 1 from Two slots'],
    ] as const)(
        'keeps the same %s as the summary moves and text grows, so they keep focus',
        async (_uses, maximum, role, name) => {
            const row = (summaryBelow: boolean) => (
                <ResourceRow
                    onChange={onChange}
                    name="Two slots"
                    summary="Short rest"
                    current={1}
                    maximum={maximum}
                    summaryBelow={summaryBelow}
                />
            );
            await render(row(false));
            const control = screen.getByRole(role, { name });

            for (const summaryBelow of [true, false]) {
                await screen.rerender(row(summaryBelow));

                expect(screen.getByRole(role, { name })).toBe(control);

                for (const fontScale of [2, 1]) {
                    await setFontScale(fontScale);

                    expect(screen.getByRole(role, { name })).toBe(control);
                }
            }
        },
    );
});
