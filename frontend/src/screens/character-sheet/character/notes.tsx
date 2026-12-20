import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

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
                <InsetPressable
                    aria-expanded={open}
                    // Reaches 44 points with the button's own 20.
                    hitSlop={{ top: 12, bottom: 12 }}
                    onPress={() => setOpen(!open)}
                    style={styles.toggle}
                >
                    <Text style={styles.toggleText}>{open ? 'Show less' : 'Show all'}</Text>
                </InsetPressable>
            )}
        </Block>
    );
}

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
    toggle: {
        alignSelf: 'flex-end',
        justifyContent: 'center',
        minHeight: 20,
        marginTop: 6,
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
