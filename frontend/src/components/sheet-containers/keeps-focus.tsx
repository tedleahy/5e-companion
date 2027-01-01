import { useEffectEvent, useLayoutEffect, useRef, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';

type KeepsFocusProps = Pick<ViewProps, 'style' | 'testID'> & {
    works?: boolean;
    onLost: () => void;
    children: ReactNode;
};

/**
 * Sends focus somewhere else when the control that has it goes away or stops working. Without this, the
 * browser drops it to the page, and Android gives it to whatever comes first. Focus that isn't inside
 * is left alone.
 *
 * @param props.works - Whether the control can be pressed. Defaults to true.
 * @param props.onLost - Gives focus to a control that stays.
 * @param props.view - Any `style` and `testID` for the view around the control.
 * @param props.children - The control.
 */
export function KeepsFocus({ works = true, onLost, children, ...view }: KeepsFocusProps) {
    const hasFocus = useRef(false);
    const passOn = useEffectEvent(() => {
        if (!hasFocus.current) return;
        hasFocus.current = false;
        onLost();
    });

    // Once the rest of the page has settled, so that what's chosen can take focus. That's still before the
    // browser takes it from a disabled button, which would look like the player leaving.
    useLayoutEffect(() => {
        if (!works) queueMicrotask(passOn);
    }, [works]);
    useLayoutEffect(() => () => queueMicrotask(passOn), []);

    return (
        <View
            {...view}
            onFocus={() => {
                hasFocus.current = true;
            }}
            onBlur={() => {
                hasFocus.current = false;
            }}
        >
            {children}
        </View>
    );
}
