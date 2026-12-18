import { render, screen } from '@testing-library/react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { ResourceRow } from './resource-row';

beforeEach(() => setFontScale(1));

const pips = () => screen.getAllByTestId('pip', { includeHiddenElements: true });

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
