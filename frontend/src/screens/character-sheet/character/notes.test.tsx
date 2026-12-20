import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, View } from 'react-native';

import { setFontScale } from '@/test-utils/window';
import { colors } from '@/theme';

import { Notes } from './notes';

beforeEach(() => setFontScale(1));

afterEach(() => {
    jest.restoreAllMocks();
});

/** The height of one line of a note at normal text size, and the space above and below them. */
const LINE = 19;
const PADDING = 10;

/** Reports how tall the note's text came out, as the device does once it has wrapped the lines. */
async function layOut(height: number) {
    await fireEvent(screen.getByTestId('note-text'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height } },
    });
}

describe('Notes', () => {
    it('shows six lines whole, with no button', async () => {
        await render(<Notes notes="Owes the Fiend one favor." />);
        await layOut(6 * LINE);

        expect(screen.getByTestId('note')).toHaveStyle({
            height: 6 * LINE + 2 * PADDING,
            backgroundColor: colors.wash,
            boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
        });

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('folds a seventh line away until Show all is pressed', async () => {
        await render(<Notes notes="Owes the Fiend one favor." />);
        await layOut(7 * LINE);
        const button = screen.getByRole('button', { name: 'Show all' });

        // No space under the last line, or the top of the seventh would show in it.
        expect(screen.getByTestId('note')).toHaveStyle({
            height: 6 * LINE + PADDING,
            overflow: 'hidden',
        });

        expect(button).toBeCollapsed();

        await fireEvent.press(button);

        expect(screen.getByTestId('note')).toHaveStyle({ height: 7 * LINE + 2 * PADDING });

        expect(button).toBeExpanded();

        await fireEvent.press(screen.getByRole('button', { name: 'Show less' }));

        expect(screen.getByTestId('note')).toHaveStyle({ height: 6 * LINE + PADDING });
    });

    it('counts lines at the size the text is drawn', async () => {
        await setFontScale(2);
        await render(<Notes notes="Owes the Fiend one favor." />);
        await layOut(6 * LINE * 2);

        expect(screen.queryByRole('button')).toBeNull();

        await layOut(7 * LINE * 2);

        expect(screen.getByTestId('note')).toHaveStyle({ height: 6 * LINE * 2 + PADDING });
    });

    it('folds at a whole line when the device rounds line heights up', async () => {
        await render(<Notes notes="Owes the Fiend one favor." />);
        await layOut(6 * 19.5);

        expect(screen.queryByRole('button')).toBeNull();

        await layOut(8 * 19.5);

        expect(screen.getByTestId('note')).toHaveStyle({ height: 6 * 19.5 + PADDING });
    });

    it('makes Show all 44 points tall to press', async () => {
        await render(<Notes notes="Owes the Fiend one favor." />);
        await layOut(7 * LINE);

        expect(screen.getByRole('button')).toHaveStyle({ minHeight: 20 });

        expect(screen.getByRole('button')).toHaveProp('hitSlop', { top: 12, bottom: 12 });
    });

    it.each([
        ['scrolls to the button when the keyboard is on it', {}, 1],
        ['leaves the scroll alone for a mouse', null, 0],
    ])('%s, as the note opens', async (_, focusVisible, scrolls) => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const scrollIntoView = jest.fn();
        // Stand in for the DOM methods that a view's ref has in a browser.
        const dom = { scrollIntoView, querySelector: () => focusVisible };
        const viewProto = View.prototype as unknown as Record<string, unknown>;
        const { scrollIntoView: originalScroll, querySelector: originalQuery } = viewProto;
        Object.assign(viewProto, dom);

        try {
            await render(<Notes notes="Owes the Fiend one favor." />);
            await layOut(7 * LINE);
            scrollIntoView.mockClear();
            await fireEvent.press(screen.getByRole('button', { name: 'Show all' }));

            expect(scrollIntoView).toHaveBeenCalledTimes(scrolls);

            if (scrolls) expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
        } finally {
            Object.assign(viewProto, {
                scrollIntoView: originalScroll,
                querySelector: originalQuery,
            });
        }
    });
});
