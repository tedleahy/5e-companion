import { fireEvent, render, screen } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { FindField } from './find-field';

describe('FindField', () => {
    it('shows the clear button only with text and returns focus to the input when cleared', async () => {
        const focus = jest.mocked(
            (TextInput as unknown as { prototype: { focus: () => void } }).prototype.focus,
        );
        focus.mockClear();
        const onClear = jest.fn();
        await render(
            <FindField
                value=""
                placeholder="Find a spell"
                onChangeText={jest.fn()}
                onClear={onClear}
            />,
        );

        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();

        await screen.rerender(
            <FindField
                value="hex"
                placeholder="Find a spell"
                onChangeText={jest.fn()}
                onClear={onClear}
            />,
        );

        const clear = screen.getByRole('button', { name: 'Clear search' });
        expect(clear).toHaveStyle({ width: 44, height: 44 });

        await fireEvent.press(clear);

        expect(onClear).toHaveBeenCalledTimes(1);

        expect(focus).toHaveBeenCalledTimes(1);
    });
});
