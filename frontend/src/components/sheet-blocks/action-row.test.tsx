import { render, screen, within } from '@testing-library/react-native';

import { colors } from '@/theme';

import { ActionRow } from './action-row';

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
