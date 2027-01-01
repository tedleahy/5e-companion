import { useRef, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { focusView } from '@/components/sheet-containers/focus';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { StepButton } from '@/components/step-button';

type StepPairProps = {
    size: 'large' | 'small';
    lowerLabel: string;
    raiseLabel: string;
    onLower: (() => void) | null;
    onRaise: (() => void) | null;
    onFocusLost: () => void;
    children: ReactNode;
};

/**
 * A minus and a plus button around a number. When the one with focus can't go further, the other gets
 * focus.
 *
 * @param props.size - `large` for the block's main number, or `small` in a row.
 * @param props.lowerLabel - The minus button's name for screen readers.
 * @param props.raiseLabel - The plus button's name.
 * @param props.onLower - Takes one off. Null at the lowest the number goes.
 * @param props.onRaise - Adds one. Null at the highest.
 * @param props.onFocusLost - Moves focus on when neither button can take it.
 * @param props.children - The number.
 */
export function StepPair({
    size,
    lowerLabel,
    raiseLabel,
    onLower,
    onRaise,
    onFocusLost,
    children,
}: StepPairProps) {
    const lower = useRef<ViewInstance>(null);
    const raise = useRef<ViewInstance>(null);
    const passFocus = () => {
        // Both are null once the pair itself has gone.
        const other = onRaise ? raise.current : onLower && lower.current;
        if (other) focusView(other);
        else onFocusLost();
    };

    return (
        <View style={[styles.pair, size === 'small' && styles.small]}>
            <KeepsFocus works={onLower !== null} onLost={passFocus}>
                <StepButton
                    ref={lower}
                    size={size}
                    sign="−"
                    label={lowerLabel}
                    disabled={onLower === null}
                    onPress={() => onLower?.()}
                />
            </KeepsFocus>
            {children}
            <KeepsFocus works={onRaise !== null} onLost={passFocus}>
                <StepButton
                    ref={raise}
                    size={size}
                    sign="+"
                    label={raiseLabel}
                    disabled={onRaise === null}
                    onPress={() => onRaise?.()}
                />
            </KeepsFocus>
        </View>
    );
}

const styles = StyleSheet.create({
    pair: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    small: { gap: 8 },
});
