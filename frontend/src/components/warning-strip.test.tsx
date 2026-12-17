import { render, screen } from '@testing-library/react-native';

import { colors, fonts } from '@/theme';

import { WarningStrip } from './warning-strip';

describe('WarningStrip', () => {
    it('is a note with a bold lead, the detail and an icon, and no button by default', async () => {
        await render(<WarningStrip lead="No ability scores yet." detail="Dashes until then." />);
        const strip = screen.getByTestId('warning-strip');

        expect(strip).toHaveProp('role', 'note');

        expect(strip).toHaveTextContent('No ability scores yet. Dashes until then.');

        expect(strip).toHaveStyle({
            backgroundColor: colors.card,
            borderLeftWidth: 4,
            borderLeftColor: colors.accentText,
        });

        expect(screen.getByText('No ability scores yet.')).toHaveStyle({ fontFamily: fonts.bold });

        expect(screen.getByTestId('warning-icon', { includeHiddenElements: true })).toHaveProp(
            'width',
            16,
        );

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('takes a button', async () => {
        await render(
            <WarningStrip lead="Three slots marked spent." detail="Two exist." action="Fix" />,
        );

        expect(screen.getByRole('button', { name: 'Fix' })).toBeOnTheScreen();

        expect(screen.getByText('Fix')).toHaveStyle({ color: colors.accentText });
    });
});
