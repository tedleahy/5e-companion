import { useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import {
    characterWriter,
    type CharacterWriter,
    type CharacterWriterState,
} from '@/api/character-writer';

/**
 * Changes one character's sheet. Every component that asks for the same character shares one writer,
 * so all of them see what's being saved, what failed and the note being typed.
 *
 * @param id - The character, whose sheet `useCharacterSheet` has already loaded.
 * @returns What the controls show, and the writer that changes it.
 */
export function useCharacterWriter(id: string): [CharacterWriterState, CharacterWriter] {
    const writer = characterWriter(useQueryClient(), id);
    return [useSyncExternalStore(writer.subscribe, writer.getState), writer];
}
