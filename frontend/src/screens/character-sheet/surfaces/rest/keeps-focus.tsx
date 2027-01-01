import { useEffectEvent, useLayoutEffect, useRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

type KeepsFocusProps = {
    works?: boolean;
    onLost: () => void;
    style?: StyleProp<ViewStyle>;
    children: ReactNode;
};

/**
 * Sends focus somewhere else when the control that has it goes away or stops working. Without this, the
 * browser drops it to the page, and Android gives it to whatever comes first. Focus that isn't inside
 * is left alone.
 *
 * @param props.works - Whether the control can be pressed. Defaults to true.
 * @param props.onLost - Gives focus to a control that stays.
 * @param props.style - Layout for the view around the control.
 * @param props.children - The control.
 */
export function KeepsFocus({ works = true, onLost, style, children }: KeepsFocusProps) {
    const hasFocus = useRef(false);
    const passOn = useEffectEvent(() => {
        if (!hasFocus.current) return;
        hasFocus.current = false;
        onLost();
    });

    // Before the browser takes focus from a disabled button, which would look like the player leaving.
    useLayoutEffect(() => {
        if (!works) passOn();
    }, [works]);
    useLayoutEffect(
        () => () => {
            // Once the rest of the page has settled, so that nothing that's also going gets it.
            queueMicrotask(passOn);
        },
        [],
    );

    return (
        <View
            onFocus={() => {
                hasFocus.current = true;
            }}
            onBlur={() => {
                hasFocus.current = false;
            }}
            style={style}
        >
            {children}
        </View>
    );
}
