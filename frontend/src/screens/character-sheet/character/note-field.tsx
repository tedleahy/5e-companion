import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import {
    Platform,
    StyleSheet,
    Text,
    TextInput,
    useWindowDimensions,
    View,
    type LayoutChangeEvent,
    type TextInputInstance,
    type ViewInstance,
} from 'react-native';

import { InsetPressable } from '@/components/inset-pressable';
import { scaleText } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { SectionMoverContext } from '../section-mover';

/** The note's text at normal text size, and the space around it, in points. */
const TEXT_SIZE = { fontSize: 13, lineHeight: 19 };
const PADDING_VERTICAL = 10;
const PADDING_HORIZONTAL = 11;
/** A full touch target. */
const MIN_HEIGHT = 44;

/** How many lines a folded note shows. */
const FOLDED_LINES = 6;

type NoteFieldProps = {
    label: string;
    placeholder: string;
    value: string;
    startsOpen: boolean;
    onChangeText: (text: string) => void;
    onBlur: () => void;
    above?: ReactNode;
    action?: ReactNode;
    children?: ReactNode;
};

/**
 * A field for a note of any length, which grows with the text. A note over six lines is folded until
 * it's focused or opened with its button, so it doesn't push what follows away. It then stays open
 * until it's folded again. Folding it on blur would move the page under the finger that caused it.
 *
 * @param props.label - The field's name for screen readers.
 * @param props.placeholder - What an empty field says.
 * @param props.value - The text as typed, with its line breaks.
 * @param props.startsOpen - Whether a long note is open to begin with. Only the first value counts.
 * @param props.onChangeText - Runs on every change.
 * @param props.onBlur - Runs when the field loses focus.
 * @param props.above - What goes over the field. If it comes or grows while the player is typing, the
 *   section scrolls with it, so the line being typed stays where it is.
 * @param props.action - A button to go beside Show all, whose hit area reaches at most 6 points up.
 * @param props.children - The text under the field.
 */
export function NoteField({
    label,
    placeholder,
    value,
    startsOpen,
    onChangeText,
    onBlur,
    above,
    action,
    children,
}: NoteFieldProps) {
    const { fontScale } = useWindowDimensions();
    const [textHeight, setTextHeight] = useState(0);
    const [open, setOpen] = useState(startsOpen);
    const [focused, setFocused] = useState(false);
    const inputRef = useRef<TextInputInstance>(null);
    const toggleRef = useRef<ViewInstance>(null);
    const moveSection = use(SectionMoverContext);
    // The size of what's over the field. Null when nothing is.
    const aboveSize = useRef<{ width: number; height: number } | null>(null);

    // Opening the note pushes the button down, so follow it when the keyboard is on it.
    useEffect(() => {
        if (Platform.OS === 'web') keepFocusInView(toggleRef.current as unknown as Element | null);
    }, [open]);

    useEffect(() => {
        if (!above) aboveSize.current = null;
    }, [above]);

    const followAbove = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
        const { width, height } = aboveSize.current ?? { width: layout.width, height: 0 };
        aboveSize.current = layout;
        // At a new width all of the text wraps again, and the sheet keeps its own place.
        if (focused && width === layout.width) moveSection(layout.height - height);
    };

    const text = scaleText(TEXT_SIZE, fontScale);
    // Android rounds line heights up to whole pixels, so the text comes out a little over a whole
    // number of lines.
    const lines = Math.round(textHeight / text.lineHeight);
    const long = lines > FOLDED_LINES;
    const fullHeight = Math.max(MIN_HEIGHT, textHeight + PADDING_VERTICAL * 2);
    const height =
        long && !open
            ? // No space at the bottom, where the top of the next line would show.
              PADDING_VERTICAL + (textHeight / lines) * FOLDED_LINES
            : fullHeight;

    return (
        <>
            {above && (
                <View testID="note-above" onLayout={followAbove}>
                    {above}
                </View>
            )}
            <View testID="note" style={[styles.box, { height }, focused && styles.focused]}>
                {/* A browser's text area doesn't grow with its text, so this copy measures it. */}
                <View aria-hidden style={styles.measure}>
                    {/* Scaled here, because Android enlarges large text by less than `fontScale`, and
                        the fold has to know the real line height. */}
                    <Text
                        testID="note-text"
                        allowFontScaling={false}
                        textBreakStrategy="simple"
                        onLayout={({ nativeEvent }) => setTextHeight(nativeEvent.layout.height)}
                        style={[styles.text, text]}
                    >
                        {/* Browsers leave out an empty last line, where the player types next. */}
                        {value === '' || value.endsWith('\n') ? `${value}\u200b` : value}
                    </Text>
                </View>
                {/* As tall as its text even when folded, and the box cuts it off. One that scrolled
                    inside would take drags meant for the page. */}
                <TextInput
                    ref={inputRef}
                    multiline
                    scrollEnabled={false}
                    allowFontScaling={false}
                    textBreakStrategy="simple"
                    // In landscape, Android would cover the sheet and the note's buttons with its own.
                    disableFullscreenUI
                    aria-label={label}
                    placeholder={placeholder}
                    placeholderTextColor={colors.dim}
                    value={value}
                    onChangeText={onChangeText}
                    onFocus={() => {
                        setFocused(true);
                        setOpen(true);
                    }}
                    onBlur={() => {
                        setFocused(false);
                        onBlur();
                    }}
                    style={[styles.text, styles.input, text, { minHeight: fullHeight }]}
                />
            </View>
            <View style={styles.foot}>
                {children}
                <View style={styles.actions}>
                    {action}
                    {long && (
                        <View ref={toggleRef} style={styles.toggleSpace}>
                            <InsetPressable
                                aria-expanded={open}
                                // Reaches 44 points with the button's own 20, and stops at the field.
                                hitSlop={{ top: 6, bottom: 18 }}
                                onPress={() => {
                                    // Nobody can type in a line that's folded away.
                                    if (open) inputRef.current?.blur();
                                    setOpen(!open);
                                }}
                                style={styles.toggle}
                            >
                                <Text style={styles.toggleText}>
                                    {open ? 'Show less' : 'Show all'}
                                </Text>
                            </InsetPressable>
                        </View>
                    )}
                </View>
            </View>
        </>
    );
}

/**
 * Scrolls an element just into view if something in it shows keyboard focus. A mouse press focuses
 * the button too, but then the player is reading the note and shouldn't be moved.
 */
function keepFocusInView(element: Element | null) {
    if (element?.querySelector(':focus-visible')) element.scrollIntoView({ block: 'nearest' });
}

/** How far the button's focus outline reaches past its edges, in points. */
const FOCUS_OUTLINE = 5;

const styles = StyleSheet.create({
    box: {
        overflow: 'hidden',
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    focused: {
        boxShadow: `inset 0 0 0 2px ${colors.structural}`,
    },
    // Out of the box's layout, so the box's height never limits the height the text reports.
    measure: {
        position: 'absolute',
        top: PADDING_VERTICAL,
        left: PADDING_HORIZONTAL,
        right: PADDING_HORIZONTAL,
        opacity: 0,
        pointerEvents: 'none',
    },
    text: {
        fontFamily: fonts.regular,
        color: colors.text,
    },
    input: {
        paddingVertical: PADDING_VERTICAL,
        paddingHorizontal: PADDING_HORIZONTAL,
        textAlignVertical: 'top',
        // The new height comes a moment after a new line, which would flash a scrollbar.
        overflow: 'hidden',
        // The box draws the focus ring.
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    foot: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 10,
        rowGap: 4,
        minHeight: 20,
        marginTop: 6,
    },
    actions: {
        flexGrow: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 10,
        // Room for both hit areas when the largest text puts one button above the other.
        rowGap: 16,
    },
    // Holds the focus outline, so scrolling this into view brings all of it.
    toggleSpace: {
        marginLeft: 'auto',
        marginVertical: -FOCUS_OUTLINE,
        paddingVertical: FOCUS_OUTLINE,
    },
    toggle: {
        justifyContent: 'center',
        minHeight: 20,
        // Keeps the pressed ring off the text, which still lines up with the box's edge.
        paddingHorizontal: 6,
        marginRight: -6,
    },
    toggleText: {
        fontFamily: fonts.bold,
        fontSize: 12,
        color: colors.structural,
    },
});
