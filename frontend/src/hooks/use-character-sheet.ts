import { useQuery } from '@tanstack/react-query';

import { characterSheetQueryKey, fetchCharacterSheet } from '@/api/characters';

/** The query for one character's whole sheet, by the character's id. */
export function useCharacterSheet(id: string) {
    return useQuery({
        queryKey: characterSheetQueryKey(id),
        queryFn: ({ signal }) => fetchCharacterSheet(id, signal),
    });
}
