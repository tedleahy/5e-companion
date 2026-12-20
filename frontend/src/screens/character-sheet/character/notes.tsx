import { useEffect, useRef, useState } from 'react';
import {
    Platform,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';

import { InsetPressable } from '@/components/inset-pressable';
import { Block } from '@/components/sheet-blocks/block';
import { scaleText } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

/** The note's text at normal text size, and the space around it, in points. */
const TEXT_SIZE = { fontSize: 13, lineHeight: 19 };
const PADDING_VERTICAL = 10;
const PADDING_HORIZONTAL = 11;

/** How many lines a folded note shows. */
const FOLDED_LINES = 6;

/**
 * The player's notes. A note over six lines is folded, with a button that opens it, so it doesn't
 * push the rest of the tab away.
 *
 * @param props.notes - The notes as typed, with their line breaks.
 */
export function Notes({ notes }: { notes: string }) {
    const { fontScale } = useWindowDimensions();
    const [textHeight, setTextHeight] = useState(0);
    const [open, setOpen] = useState(false);
    const toggleRef = useRef<ViewInstance>(null);

    // Opening the note pushes the button down, so follow it when the keyboard is on it.
    useEffect(() => {
        if (Platform.OS === 'web') keepFocusInView(toggleRef.current as unknown as Element | null);
    }, [open]);

    const text = scaleText(TEXT_SIZE, fontScale);
    // Android rounds line heights up to whole pixels, so the text comes out a little over a whole
    // number of lines.
    const lines = Math.round(textHeight / text.lineHeight);
    const long = lines > FOLDED_LINES;
    const height =
        long && !open
            ? // No space at the bottom, where the top of the next line would show.
              PADDING_VERTICAL + (textHeight / lines) * FOLDED_LINES
            : textHeight + PADDING_VERTICAL * 2;

    return (
        <Block title="Notes" note="Saves as you type">
            <View testID="note" style={[styles.note, { height }]}>
                {/* Scaled here, because Android enlarges large text by less than `fontScale`, and the
                    fold has to know the real line height. */}
                <Text
                    testID="note-text"
                    allowFontScaling={false}
                    onLayout={({ nativeEvent }) => setTextHeight(nativeEvent.layout.height)}
                    style={[styles.text, text]}
                >
                    {notes}
                </Text>
            </View>
            {long && (
                <View ref={toggleRef} style={styles.toggleSpace}>
                    <InsetPressable
                        aria-expanded={open}
                        // Reaches 44 points with the button's own 20.
                        hitSlop={{ top: 12, bottom: 12 }}
                        onPress={() => setOpen(!open)}
                        style={styles.toggle}
                    >
                        <Text style={styles.toggleText}>{open ? 'Show less' : 'Show all'}</Text>
                    </InsetPressable>
                </View>
            )}
        </Block>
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
    note: {
        overflow: 'hidden',
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    text: {
        // Out of the box's layout, so the box's height never limits the height the text reports.
        position: 'absolute',
        top: PADDING_VERTICAL,
        left: PADDING_HORIZONTAL,
        right: PADDING_HORIZONTAL,
        fontFamily: fonts.regular,
        color: colors.text,
    },
    // Holds the focus outline, so scrolling this into view brings all of it.
    toggleSpace: {
        alignSelf: 'flex-end',
        marginTop: 6 - FOCUS_OUTLINE,
        marginBottom: -FOCUS_OUTLINE,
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
