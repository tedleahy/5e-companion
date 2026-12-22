import { useState } from 'react';
import {
    Platform,
    type FocusEvent,
    type GestureResponderEvent,
    type PressableProps,
} from 'react-native';

/** A control's own handlers, which still run alongside the feedback state. */
type FeedbackHandlers = Pick<PressableProps, 'onPressIn' | 'onPressOut' | 'onFocus' | 'onBlur'>;

/**
 * Tracks whether a control should show its keyboard focus ring. Spread `handlers` onto the
 * control.
 *
 * @param forward - The control's own `onFocus` and `onBlur`, called after the state updates.
 */
export function useFocusVisible({
    onFocus,
    onBlur,
}: Pick<FeedbackHandlers, 'onFocus' | 'onBlur'> = {}) {
    const [focusVisible, setFocusVisible] = useState(false);

    return {
        focusVisible,
        handlers: {
            onFocus: (event: FocusEvent) => {
                setFocusVisible(isFocusVisible(event));
                onFocus?.(event);
            },
            onBlur: (event: FocusEvent) => {
                setFocusVisible(false);
                onBlur?.(event);
            },
        },
    };
}

/**
 * Tracks whether a pressable is held down and whether it should show its keyboard focus ring, so
 * it can draw its own pressed and focused looks. Spread `handlers` onto the pressable.
 *
 * @param forward - The pressable's own press and focus handlers, called after the state updates.
 */
export function usePressFeedback(forward: FeedbackHandlers = {}) {
    const [pressed, setPressed] = useState(false);
    const focus = useFocusVisible(forward);

    return {
        pressed,
        focusVisible: focus.focusVisible,
        handlers: {
            ...focus.handlers,
            onPressIn: (event: GestureResponderEvent) => {
                setPressed(true);
                forward.onPressIn?.(event);
            },
            onPressOut: (event: GestureResponderEvent) => {
                setPressed(false);
                forward.onPressOut?.(event);
            },
        },
    };
}

/**
 * Whether a focus should show a focus ring. Only on web, and only where the browser would show its
 * own focus indicator: a click focuses the element too, but shouldn't leave a ring behind.
 */
function isFocusVisible(event: FocusEvent): boolean {
    if (Platform.OS !== 'web') return false;

    // On web, React Native Web hands over the DOM event, so the target is the element itself.
    const target = event.currentTarget as unknown as Partial<Pick<Element, 'matches'>>;
    return target.matches?.(':focus-visible') ?? true;
}
