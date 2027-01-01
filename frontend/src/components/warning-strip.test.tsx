import { fireEvent, render, screen } from '@testing-library/react-native';

import { colors, fonts } from '@/theme';

import { WarningStrip } from './warning-strip';

describe('WarningStrip', () => {
    it('is a note with a bold lead, the detail and an icon, and no button by default', async () => {
        await render(<WarningStrip lead="Level above 20." detail="Check your classes." />);
        const strip = screen.getByTestId('warning-strip');

        expect(strip).toHaveProp('role', 'note');

        expect(strip).toHaveTextContent('Level above 20. Check your classes.');

        expect(strip).toHaveStyle({
            backgroundColor: colors.card,
            borderLeftWidth: 4,
            borderLeftColor: colors.accentText,
        });

        expect(screen.getByText('Level above 20.')).toHaveStyle({ fontFamily: fonts.bold });

        expect(screen.getByTestId('warning-icon', { includeHiddenElements: true })).toHaveProp(
            'width',
            16,
        );

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('takes a button', async () => {
        const onAction = jest.fn();
        await render(
            <WarningStrip
                lead="Three slots marked spent."
                detail="Two exist."
                action="Fix"
                onAction={onAction}
            />,
        );
        await fireEvent.press(screen.getByRole('button', { name: 'Fix' }));

        expect(onAction).toHaveBeenCalledTimes(1);

        expect(screen.getByRole('button', { name: 'Fix' })).toBeOnTheScreen();

        expect(screen.getByText('Fix')).toHaveStyle({ color: colors.accentText });
    });
});

it('takes the wash background inside a block, whose own surface is the card color', async () => {
    await render(<WarningStrip lead="Lead." detail="Detail." inBlock />);

    expect(screen.getByTestId('warning-strip')).toHaveStyle({ backgroundColor: colors.wash });
});
