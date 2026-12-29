import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';

import { useCharacterWriter } from './use-character-writer';

/** How long typing has to stop before the note is saved, in milliseconds. */
const PAUSE_MS = 900;

/**
 * A character's notes as the player types them. Saves when typing pauses, when `saveTyped` is
 * called, when the component goes and when the app goes into the background. The writer looks after
 * everything that happens to a save from there.
 *
 * @param id - The character, whose sheet has to be loaded.
 */
export function useNotes(id: string) {
    const client = useQueryClient();
    const [state, writer] = useCharacterWriter(id);
    // The writer drops a saved draft a moment before the sheet's own props catch up. Read from the
    // cache, so that the old note doesn't show in between.
    const saved = useSyncExternalStore(
        (listener) => client.getQueryCache().subscribe(listener),
        () => client.getQueryData<CharacterSheet>(characterSheetQueryKey(id))?.notes ?? null,
    );
    // Set while there's typing that hasn't been sent.
    const pause = useRef<ReturnType<typeof setTimeout> | null>(null);

    const saveTyped = useCallback(() => {
        if (pause.current === null) return;
        clearTimeout(pause.current);
        pause.current = null;
        writer.saveNotes();
    }, [writer]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (next) => {
            if (next !== 'active') saveTyped();
        });
        return () => {
            subscription.remove();
            saveTyped();
        };
    }, [saveTyped]);

    const { draft, conflict, saved: lastSaved } = state.notes;
    const failure = state.failures.notes ?? null;

    return {
        /** What the field shows: the draft, or the sheet's own note. */
        text: draft ?? saved ?? '',
        /** Whether there's typing that Rails doesn't have yet. */
        unsaved: draft !== null,
        /** Whether the note on the sheet is the one last saved from here. */
        justSaved: lastSaved !== null && lastSaved.text === saved,
        failure,
        conflict,
        edit(text: string) {
            if (pause.current !== null) clearTimeout(pause.current);
            writer.editNotes(text);
            pause.current = setTimeout(saveTyped, PAUSE_MS);
        },
        /** Saves now, if the player has typed since the last save. */
        saveTyped,
        tryAgain: writer.saveNotes,
        keepSaved: writer.keepSavedNote,
        overwriteSaved: writer.overwriteSavedNote,
    };
}
