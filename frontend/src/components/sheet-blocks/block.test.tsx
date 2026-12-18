import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { colors, offsetShadow } from '@/theme';

import { Block, GroupLabel } from './block';

describe('Block', () => {
    it('is a shadowed card with a heading, a dim note and its rows', async () => {
        await render(
            <Block title="Resources" note="Tap a box to spend">
                <Text>Pact magic</Text>
            </Block>,
        );
        const heading = screen.getByRole('heading', { name: 'Resources' });

        expect(heading).toHaveProp('aria-level', 2);

        expect(heading).toHaveStyle({ fontSize: 15.5, color: colors.structural });

        expect(screen.getByText('Tap a box to spend')).toHaveStyle({ color: colors.dim });

        expect(screen.getByText('Pact magic')).toBeOnTheScreen();

        expect(screen.getByTestId('block')).toHaveStyle({
            backgroundColor: colors.card,
            borderWidth: 2,
            borderColor: colors.structural,
            boxShadow: offsetShadow(5, 'accent'),
        });
    });

    it('puts the note at the right of the heading, and nothing there without one', async () => {
        await render(<Block title="Attuned" note="1 of 3" />);
        const head = () => screen.getByTestId('block-head');

        expect(head()).toHaveStyle({ flexDirection: 'row', alignItems: 'center' });

        expect(head()).toHaveTextContent('Attuned1 of 3');

        expect(screen.getByText('1 of 3')).toHaveStyle({ marginLeft: 'auto' });

        await screen.rerender(<Block title="Attuned" />);

        expect(head()).toHaveTextContent('Attuned');

        expect(head().children).toHaveLength(1);
    });

    it('takes a deeper heading level', async () => {
        await render(<Block title="Attacks" headingLevel={3} />);

        expect(screen.getByRole('heading')).toHaveProp('aria-level', 3);
    });
});

describe('GroupLabel', () => {
    it('is dim text', async () => {
        await render(<GroupLabel>Bonus action</GroupLabel>);

        expect(screen.getByText('Bonus action')).toHaveStyle({ color: colors.dim, fontSize: 10.5 });
    });

    it('sits 11 points under a title, as it does under a row', async () => {
        await render(<GroupLabel first>Action</GroupLabel>);

        // The title already leaves 9.
        expect(screen.getByText('Action')).toHaveStyle({ marginTop: 2 });

        await screen.rerender(<GroupLabel>Action</GroupLabel>);

        expect(screen.getByText('Action')).toHaveStyle({ marginTop: 11 });
    });
});
