import type { RefObject } from 'react';
import { Pressable, StyleSheet, type TextInputInstance } from 'react-native';

import { useFocusVisible } from '@/hooks/use-press-feedback';
import { colors } from '@/theme';

import { ClearIcon } from './clear-icon';
import { HitArea } from './hit-area';

type ClearSearchButtonProps = {
    inputRef: RefObject<TextInputInstance | null>;
    onClear: () => void;
    size: number;
    inset?: number;
};

/**
 * The square × at a search field's right end. It isn't a printed surface, so it has no shadow and
 * doesn't sink when pressed. On the web, its keyboard focus ring sits inside the field.
 *
 * @param props.inputRef - The field's input. It gets focus back after clearing, so the keyboard
 *   stays up for the next search. On the web, pressing the button focuses it, and the button goes
 *   once the field is empty.
 * @param props.onClear - Empties the search.
 * @param props.size - The button's width and height in points.
 * @param props.inset - The field's border width. The button sits inside the border, and presses
 *   reach out over it to the field's edge. Defaults to 0, for a field with no border.
 */
export function ClearSearchButton({ inputRef, onClear, size, inset = 0 }: ClearSearchButtonProps) {
    const { focusVisible, handlers } = useFocusVisible();
    const hitSlop =
        inset > 0 ? { top: inset, right: inset, bottom: inset, left: inset } : undefined;

    return (
        <Pressable
            {...handlers}
            role="button"
            aria-label="Clear search"
            onPress={() => {
                onClear();
                inputRef.current?.focus();
            }}
            hitSlop={hitSlop}
            style={[
                styles.clear,
                { top: inset, right: inset, width: size, height: size },
                focusVisible && styles.focusRing,
            ]}
        >
            {hitSlop && <HitArea hitSlop={hitSlop} />}
            <ClearIcon color={colors.structural} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    clear: {
        position: 'absolute',
        alignItems: 'center',
        justifyContent: 'center',
    },
    focusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: -4,
        outlineColor: colors.structural,
    },
});
