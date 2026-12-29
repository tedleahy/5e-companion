import { useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { WriteFailure } from '@/api/character-writer';
import { ApiError } from '@/api/client';
import { firstName } from '@/characters/display';
import { SecondaryButton } from '@/components/buttons';
import { FocusKeeper } from '@/components/focus-keeper';
import { InsetPressable } from '@/components/inset-pressable';
import { Block } from '@/components/sheet-blocks/block';
import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useNotes } from '@/hooks/use-notes';
import { colors, fonts } from '@/theme';

import { NoteField } from './note-field';

/** What the strip says when another device's note would be lost. */
const CONFLICT = {
    lead: 'This note changed on another device.',
    detail: 'Choose which one to keep. The other is deleted.',
};

/**
 * The player's notes, which save as they type. When a save fails the text stays, with a way to try
 * again. When another device has changed the note, nothing is saved until the player picks one.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 */
export function Notes({ sheet }: { sheet: CharacterSheet }) {
    const notes = useNotes(sheet.id);
    const { text, unsaved, failure, conflict } = notes;
    const [startsOpen] = useState(unsaved);
    const verb = useBreakpoint() === 'desktop' ? 'Click' : 'Tap';
    const bodyRef = useRef<ViewInstance>(null);

    const failed = failure && failureText(failure, text);
    const status = conflict
        ? 'Kept on this device until you choose.'
        : unsaved
          ? 'Saving'
          : notes.justSaved
            ? 'Saved'
            : '';
    const news = conflict ? `${CONFLICT.lead} ${CONFLICT.detail}` : failed;
    useAnnouncement(news ?? (status === 'Saved' ? status : null));

    const name = `notes about ${firstName(sheet.name)}`;

    return (
        <Block title="Notes" note={conflict ? 'Saving is paused' : 'Saves as you type'}>
            <View ref={bodyRef} tabIndex={-1} style={styles.body}>
                {/* Try again and the two choices go once they're pressed. The space around them stays,
                    so it takes keyboard focus. */}
                <FocusKeeper within={bodyRef} onFocusRemoved={() => bodyRef.current?.focus()}>
                    {conflict && <NewerNote newer={conflict.saved} draft={text} />}
                    <NoteField
                        label={conflict ? `Your draft of the ${name}` : `N${name.slice(1)}`}
                        placeholder={`${verb} to add a note`}
                        value={text}
                        startsOpen={startsOpen}
                        onChangeText={notes.edit}
                        onBlur={notes.saveTyped}
                        action={
                            failed && (
                                <InsetPressable
                                    // Reaches 44 points with the button's own 28, and stops at the
                                    // field. On the web it's measured from inside the border.
                                    hitSlop={{ top: 6, bottom: 13 }}
                                    onPress={notes.tryAgain}
                                    style={styles.tryAgain}
                                >
                                    <Text style={styles.tryAgainText}>Try again</Text>
                                </InsetPressable>
                            )
                        }
                    >
                        {failed ? (
                            <Text key="failed" role="alert" style={[styles.status, styles.failed]}>
                                {failed}
                            </Text>
                        ) : (
                            <Text key="status" role="status" style={styles.status}>
                                {status}
                            </Text>
                        )}
                    </NoteField>
                    {conflict && (
                        <View style={styles.choices}>
                            <Choice label="Use the newer note" onPress={notes.keepSaved} />
                            <Choice label="Keep my draft" onPress={notes.overwriteSaved} />
                        </View>
                    )}
                </FocusKeeper>
            </View>
        </Block>
    );
}

/** Why the note isn't saved, with what to do about it when that isn't just trying again. */
function failureText({ error }: WriteFailure, text: string): string {
    const kept = 'Not saved. Your text is kept here.';
    if (!(error instanceof ApiError)) return kept;
    // Rails can't read half an emoji. It gives no reason, or says to reload, which would lose the text.
    // With this flag, the pattern doesn't match the halves of a whole one.
    if ([400, 422].includes(error.status) && /[\ud800-\udfff]/u.test(text)) {
        return 'Not saved. Part of an emoji or symbol is missing. Delete it and try again.';
    }

    switch (error.status) {
        case 401:
            return "Not saved. You're not signed in. Your text is kept here.";
        case 422:
            return `Not saved. ${error.message}`;
        default:
            return kept;
    }
}

/**
 * The warning about a note from another device, and that note from its first line that differs.
 *
 * @param props.newer - The other device's note, or null if it was cleared there.
 * @param props.draft - What the player has typed here.
 */
function NewerNote({ newer, draft }: { newer: string | null; draft: string }) {
    const lines = (newer ?? '').split('\n');
    const draftLines = draft.split('\n');
    const start = lines.findIndex((line, index) => line !== draftLines[index]);
    // A note that only stops earlier than the draft has no line of its own to show.
    const rest = start < 0 ? '' : lines.slice(start).join('\n');
    const differs = rest.trim() !== '';
    const blank = !newer?.trim();

    return (
        <>
            <View role="alert">
                <WarningStrip {...CONFLICT} inBlock />
            </View>
            <Text style={styles.label}>
                {differs ? 'The newer note, from where it differs' : 'The newer note'}
            </Text>
            <View style={styles.newer}>
                <Text testID="newer-note" style={[styles.newerText, blank && styles.blank]}>
                    {blank ? 'Blank' : differs ? rest : newer}
                </Text>
            </View>
            <Text style={styles.label}>Your draft</Text>
        </>
    );
}

/** One of the two equal choices. They go one above the other when their labels don't both fit. */
function Choice({ label, onPress }: { label: string; onPress: () => void }) {
    const { fontScale } = useWindowDimensions();
    return (
        <SecondaryButton
            label={label}
            size="medium"
            onPress={onPress}
            style={[styles.choice, { minWidth: CHOICE_WIDTH * fontScale }]}
        />
    );
}

/** What "Use the newer note" needs on one line at normal text size, with its padding, in points. */
const CHOICE_WIDTH = 144;

const styles = StyleSheet.create({
    body: {
        // It only takes focus from a button that goes, so a ring around it would mean nothing.
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    status: {
        flexShrink: 1,
        fontFamily: fonts.medium,
        fontSize: 11,
        color: colors.dim,
    },
    failed: {
        fontFamily: fonts.bold,
        color: colors.accentText,
    },
    tryAgain: {
        justifyContent: 'center',
        minHeight: 28,
        paddingHorizontal: 11,
        backgroundColor: colors.card,
        borderWidth: 1.5,
        borderColor: colors.structural,
    },
    tryAgainText: {
        fontFamily: fonts.bold,
        fontSize: 12,
        color: colors.structural,
    },
    label: {
        marginTop: 12,
        marginBottom: 5,
        fontFamily: fonts.bold,
        fontSize: 11.5,
        color: colors.dim,
    },
    newer: {
        paddingVertical: 10,
        paddingHorizontal: 11,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    newerText: {
        fontFamily: fonts.medium,
        fontSize: 13,
        lineHeight: 19,
        color: colors.text,
    },
    blank: {
        color: colors.dim,
    },
    choices: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        // Stretching wrapped buttons makes Yoga work out the wrong heights, which cuts the last off.
        alignItems: 'flex-start',
        gap: 12,
        // Room for the hit areas of Show less above and of these.
        marginTop: 22,
    },
    choice: {
        flexGrow: 1,
        flexBasis: 0,
        paddingHorizontal: 8,
    },
});
