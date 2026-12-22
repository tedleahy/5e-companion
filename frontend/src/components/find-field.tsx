import { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';

import { colors, offsetShadow, typography } from '@/theme';

import { ClearSearchButton } from './clear-search-button';
import { focusRings } from './focus-ring';
import { SearchIcon } from './search-icon';

type FindFieldProps = {
    value: string;
    placeholder: string;
    onChangeText: (text: string) => void;
    onClear: () => void;
};

/**
 * The paper find field on the Spells and Gear tabs: card fill, 4-point accent shadow, no border, and a clear
 * button whenever text is typed. The input fills the whole field so tapping anywhere focuses it.
 *
 * @param props.value - The current search text, as typed.
 * @param props.placeholder - Shown when empty and used as the input's accessible name.
 * @param props.onChangeText - Runs on every keystroke.
 * @param props.onClear - Empties the search, then returns focus to the input.
 */
export function FindField({ value, placeholder, onChangeText, onClear }: FindFieldProps) {
    const [focused, setFocused] = useState(false);
    const inputRef = useRef<TextInputInstance>(null);
    const hasText = value !== '';

    return (
        <View style={[styles.field, focused && Platform.OS === 'web' && focusRings.card]}>
            <View style={styles.icon}>
                <SearchIcon color={colors.dim} />
            </View>
            <TextInput
                ref={inputRef}
                value={value}
                onChangeText={onChangeText}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={placeholder}
                placeholderTextColor={colors.dim}
                aria-label={placeholder}
                autoCorrect={false}
                returnKeyType="search"
                style={[
                    typography.input,
                    styles.input,
                    { paddingRight: hasText ? CLEAR_SIZE + ICON_GAP : TEXT_RIGHT },
                ]}
            />
            {hasText && (
                <ClearSearchButton inputRef={inputRef} onClear={onClear} size={CLEAR_SIZE} />
            )}
        </View>
    );
}

/** The search icon's left edge, size, and gap to the typed text, in points. */
const ICON_LEFT = 12;
const ICON_SIZE = 15;
const ICON_GAP = 8;
const TEXT_RIGHT = 12;
/** A full touch target, matching both the input height and the square clear button. */
const FIELD_HEIGHT = 44;
const CLEAR_SIZE = FIELD_HEIGHT;

const styles = StyleSheet.create({
    field: {
        minHeight: FIELD_HEIGHT,
        justifyContent: 'center',
        backgroundColor: colors.card,
        boxShadow: offsetShadow(4, 'accent'),
    },
    icon: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: ICON_LEFT,
        justifyContent: 'center',
        pointerEvents: 'none',
    },
    input: {
        minHeight: FIELD_HEIGHT,
        paddingVertical: 9,
        paddingLeft: ICON_LEFT + ICON_SIZE + ICON_GAP,
        paddingRight: TEXT_RIGHT,
        color: colors.text,
        // Leaves the focus ring to the wrapper view.
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
});
