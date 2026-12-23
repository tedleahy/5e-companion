import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, type TextInputInstance } from 'react-native';

import { colors } from '@/theme';

import { ClearSearchButton } from './clear-search-button';

afterEach(() => {
    jest.restoreAllMocks();
});

/** A ref to an input whose focus can be checked. */
function inputRef() {
    return { current: { focus: jest.fn() } as unknown as TextInputInstance };
}

describe('ClearSearchButton', () => {
    it('empties the search, then gives the input focus back', async () => {
        const ref = inputRef();
        const onClear = jest.fn();
        await render(<ClearSearchButton inputRef={ref} onClear={onClear} size={44} />);

        await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));

        expect(onClear).toHaveBeenCalledTimes(1);

        expect(ref.current.focus).toHaveBeenCalledTimes(1);
    });

    it('fills the corner of a field with no border, without reaching past it', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<ClearSearchButton inputRef={inputRef()} onClear={jest.fn()} size={44} />);
        const button = screen.getByRole('button', { name: 'Clear search' });

        expect(button).toHaveStyle({ top: 0, right: 0, width: 44, height: 44 });

        expect(button.props.hitSlop).toBeUndefined();

        expect(screen.queryByTestId('hit-area', { includeHiddenElements: true })).toBeNull();
    });

    it('sits inside a border, and answers presses out over it', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(
            <ClearSearchButton inputRef={inputRef()} onClear={jest.fn()} size={40} inset={2} />,
        );
        const button = screen.getByRole('button', { name: 'Clear search' });

        expect(button).toHaveStyle({ top: 2, right: 2, width: 40, height: 40 });

        expect(button).toHaveProp('hitSlop', { top: 2, right: 2, bottom: 2, left: 2 });

        expect(within(button).getByTestId('hit-area', { includeHiddenElements: true })).toHaveStyle(
            { top: -2, right: -2, bottom: -2, left: -2 },
        );
    });

    it('draws its keyboard focus ring inside itself on the web', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<ClearSearchButton inputRef={inputRef()} onClear={jest.fn()} size={44} />);
        const button = screen.getByRole('button', { name: 'Clear search' });
        const event = { currentTarget: { matches: () => true } };

        await fireEvent(button, 'focus', event);

        expect(button).toHaveStyle({ outlineOffset: -4, outlineColor: colors.structural });

        await fireEvent(button, 'blur', event);

        expect(button).not.toHaveStyle({ outlineWidth: 2 });
    });
});
