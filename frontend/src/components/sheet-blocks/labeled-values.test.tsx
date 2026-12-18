import { render, screen } from '@testing-library/react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { LabeledValues } from './labeled-values';

beforeEach(() => setFontScale(1));

describe('LabeledValues', () => {
    const values = [
        { label: 'Armor', value: 'Light armor' },
        { label: 'Languages', value: 'Common, Elvish, Celestial, Infernal' },
    ];

    it('pairs each dim label with its value, in order, as one element', async () => {
        await render(<LabeledValues values={values} />);

        expect(screen.getByText('Armor')).toHaveStyle({ color: colors.dim, width: 88 });

        expect(screen.getByText('Common, Elvish, Celestial, Infernal')).toHaveStyle({
            color: colors.text,
            flex: 1,
        });

        const pairs = screen.getAllByTestId('labeled-value');

        expect(pairs).toHaveLength(2);

        expect(pairs[0]).toHaveProp('accessible', true);

        expect(pairs[0]).toHaveTextContent('ArmorLight armor');
    });

    it('widens the labels with the text, then puts them above their values', async () => {
        await setFontScale(1.25);
        await render(<LabeledValues values={values} />);

        expect(screen.getByText('Armor')).toHaveStyle({ width: 110 });

        await setFontScale(2);

        expect(screen.getAllByTestId('labeled-value')[0]).toHaveStyle({ flexDirection: 'column' });
    });
});
