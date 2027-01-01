import {
    createContext,
    use,
    useEffectEvent,
    useLayoutEffect,
    useRef,
    type ReactNode,
    type RefObject,
} from 'react';
import { View, type ViewInstance } from 'react-native';

import { focusView } from '@/components/sheet-containers/focus';

/** Gives focus to a control that's always in the pad, for when nothing nearer can take it. */
export const FallbackFocusContext = createContext(() => {});

type KeepsFocusProps = {
    works?: boolean;
    to?: RefObject<ViewInstance | null> | null;
    children: ReactNode;
};

/**
 * Sends focus somewhere else when the control that has it goes away or stops working. Without this, the
 * browser drops it to the page, and Android gives it to whatever comes first. Focus that isn't inside
 * is left alone.
 *
 * @param props.works - Whether the control can be pressed. Defaults to true.
 * @param props.to - What gets focus instead, if it's still there. Otherwise `FallbackFocusContext` decides.
 * @param props.children - The control.
 */
export function KeepsFocus({ works = true, to, children }: KeepsFocusProps) {
    const giveFallbackFocus = use(FallbackFocusContext);
    const hasFocus = useRef(false);
    const passOn = useEffectEvent(() => {
        if (!hasFocus.current) return;
        hasFocus.current = false;
        if (to?.current) focusView(to.current);
        else giveFallbackFocus();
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
        >
            {children}
        </View>
    );
}
