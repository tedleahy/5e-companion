import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { colors, type Colors } from '@/theme';

import { isFocusVisible } from './focus-visible';
import { HitArea, type HitSlop } from './hit-area';

type InsetPressableProps = {
    ink?: keyof Colors;
    hitSlop?: HitSlop;
    'aria-label'?: string;
    'aria-expanded'?: boolean;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
    children?: ReactNode;
};

/**
 * A flat button inside a block: a row, a tile or a text button. Pressing it draws a ring just
 * inside its edges, and focusing it from the keyboard draws an outline around it.
 *
 * @param props.ink - The pressed ring's color token. Defaults to structural.
 * @param props.hitSlop - How far past each edge presses count, on web and native.
 * @param props['aria-label'] - The name for screen readers, when the visible text isn't enough.
 * @param props['aria-expanded'] - Whether what the button opens in place is open. Leave it out for
 *   a button that opens nothing in place.
 * @param props.onPress - Runs the action when pressed. Leave unset until the action exists; the
 *   button still looks and responds as enabled.
 * @param props.style - Styles for the button. The pressed ring replaces any `boxShadow` in it.
 * @param props.children - The button's content.
 */
export function InsetPressable({
    ink = 'structural',
    hitSlop,
    style,
    children,
    ...props
}: InsetPressableProps) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);

    return (
        <Pressable
            {...props}
            role="button"
            hitSlop={hitSlop}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                style,
                pressed && { boxShadow: `inset 0 0 0 2px ${colors[ink]}` },
                focusVisible && styles.focusRing,
            ]}
        >
            {hitSlop !== undefined && <HitArea hitSlop={hitSlop} />}
            {children}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    focusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 3,
        outlineColor: colors.structural,
    },
});
