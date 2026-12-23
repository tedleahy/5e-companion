import { act, renderHook } from '@testing-library/react-native';
import { Platform, type FocusEvent, type GestureResponderEvent } from 'react-native';

import { useFocusVisible, usePressFeedback } from './use-press-feedback';

afterEach(() => {
    jest.restoreAllMocks();
});

/** A focus event whose target answers `:focus-visible` as given. */
function focusEvent(focusVisible: boolean) {
    return { currentTarget: { matches: () => focusVisible } } as unknown as FocusEvent;
}

const pressEvent = {} as GestureResponderEvent;

describe('usePressFeedback', () => {
    it('is pressed only between press in and press out', async () => {
        const { result } = await renderHook(() => usePressFeedback());

        expect(result.current.pressed).toBe(false);

        await act(() => result.current.handlers.onPressIn(pressEvent));

        expect(result.current.pressed).toBe(true);

        await act(() => result.current.handlers.onPressOut(pressEvent));

        expect(result.current.pressed).toBe(false);
    });

    it('passes each event on to the handler it was given', async () => {
        const forward = {
            onPressIn: jest.fn(),
            onPressOut: jest.fn(),
            onFocus: jest.fn(),
            onBlur: jest.fn(),
        };
        const { result } = await renderHook(() => usePressFeedback(forward));
        const focus = focusEvent(true);

        await act(() => result.current.handlers.onPressIn(pressEvent));
        await act(() => result.current.handlers.onPressOut(pressEvent));
        await act(() => result.current.handlers.onFocus(focus));
        await act(() => result.current.handlers.onBlur(focus));

        expect(forward.onPressIn).toHaveBeenCalledWith(pressEvent);

        expect(forward.onPressOut).toHaveBeenCalledWith(pressEvent);

        expect(forward.onFocus).toHaveBeenCalledWith(focus);

        expect(forward.onBlur).toHaveBeenCalledWith(focus);
    });
});

describe('useFocusVisible', () => {
    it('shows the ring on web only when the browser would show its own', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const { result } = await renderHook(() => useFocusVisible());

        await act(() => result.current.handlers.onFocus(focusEvent(false)));

        expect(result.current.focusVisible).toBe(false);

        await act(() => result.current.handlers.onFocus(focusEvent(true)));

        expect(result.current.focusVisible).toBe(true);

        await act(() => result.current.handlers.onBlur(focusEvent(true)));

        expect(result.current.focusVisible).toBe(false);
    });

    it('never shows the ring on native', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        const { result } = await renderHook(() => useFocusVisible());

        await act(() => result.current.handlers.onFocus(focusEvent(true)));

        expect(result.current.focusVisible).toBe(false);
    });
});
