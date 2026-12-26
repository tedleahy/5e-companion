import { render, screen, within } from '@testing-library/react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { ActionRow } from './action-row';

beforeEach(() => setFontScale(1));

describe('ActionRow', () => {
    it('is one button, at least 44 tall, with the name, summary, marks and a chevron', async () => {
        await render(
            <ActionRow
                name="Hex"
                summary="Move the curse to a new target"
                marks={[
                    { label: '2 paths', tone: 'ok' },
                    { label: 'Active', tone: 'conc' },
                ]}
            />,
        );
        const button = screen.getByRole('button');

        expect(button).toHaveStyle({ minHeight: 44 });

        expect(button.props['aria-expanded']).toBeUndefined();

        expect(within(button).getByText('Hex')).toBeOnTheScreen();

        expect(within(button).getByText('Move the curse to a new target')).toHaveStyle({
            color: colors.dim,
        });

        expect(within(button).getByText('2 paths')).toHaveStyle({ color: colors.structural });

        expect(within(button).getByText('Active')).toHaveStyle({ color: colors.overprint });

        expect(
            screen.getByTestId('chevron-right', { includeHiddenElements: true }),
        ).toBeOnTheScreen();
    });

    it('moves the marks under the text when it is too large to share the row', async () => {
        await setFontScale(1.3);
        await render(
            <ActionRow
                name="Quarterstaff"
                summary="1d6 bludgeoning"
                marks={[{ label: 'In hand', tone: 'ok' }]}
            />,
        );
        const content = () => screen.getByTestId('action-row-content');

        expect(content()).toHaveStyle({ flexDirection: 'row' });

        await setFontScale(2);

        expect(content()).toHaveStyle({ flexDirection: 'column', flex: 1 });

        expect(content()).toHaveTextContent('Quarterstaff1d6 bludgeoningIn hand');

        // The chevron stays at the right of both.
        expect(screen.getByRole('button').children.at(-1)).toBe(
            screen.getByTestId('chevron-right', { includeHiddenElements: true }),
        );
    });

    it('leaves out a missing summary', async () => {
        await render(<ActionRow name="Attack" summary={null} />);

        expect(screen.getAllByText(/./)).toHaveLength(1);
    });

    it('draws a rule above it only when asked', async () => {
        await render(<ActionRow name="Attack" summary={null} />);

        expect(screen.getByRole('button')).not.toHaveStyle({ borderTopWidth: 1.5 });

        await screen.rerender(<ActionRow name="Attack" summary={null} ruled />);

        expect(screen.getByRole('button')).toHaveStyle({
            borderTopWidth: 1.5,
            borderTopColor: colors.rule,
        });
    });
});
