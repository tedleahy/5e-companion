import { useState } from 'react';

/**
 * The text in a sheet tab's find field. It empties whenever another character is shown, so a
 * search never carries over to them, or back when the first character returns.
 *
 * @param characterId - The character whose sheet is showing.
 * @returns The search as typed, and a function that changes it.
 */
export function useCharacterSearch(characterId: string) {
    const [search, setSearch] = useState({ characterId, query: '' });

    // Resets while rendering, as React suggests for state that follows a prop: React renders again
    // straight away, before the old search reaches the screen.
    if (search.characterId !== characterId) setSearch({ characterId, query: '' });

    const setQuery = (query: string) => setSearch({ characterId, query });
    return [search.query, setQuery] as const;
}
