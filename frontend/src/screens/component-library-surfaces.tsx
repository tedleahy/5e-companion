import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { createQueryClient } from '@/api/query-client';

import { CharacterSheetScreen } from './character-sheet';
import type { SurfaceContent } from './character-sheet/surfaces';
import { HitPointPad } from './character-sheet/surfaces/hit-points-pad';
import { RestPad } from './character-sheet/surfaces/rest';
import { StatusPad } from './character-sheet/surfaces/status';

/**
 * A character sheet with the real pads, for trying how surfaces open, replace each other and close.
 *
 * @param props.sheet - The character to show. Rails doesn't have it, so changes to it aren't saved, and Rest
 *   can't say what would change.
 */
export function SurfaceExercise({ sheet }: { sheet: CharacterSheet }) {
    const [client] = useState(() => {
        const queryClient = createQueryClient();
        const { queries } = queryClient.getDefaultOptions();
        // There's no such character to ask Rails for.
        queryClient.setDefaultOptions({ queries: { ...queries, staleTime: Infinity } });
        queryClient.setQueryData(characterSheetQueryKey(sheet.id), sheet);
        return queryClient;
    });

    return (
        <QueryClientProvider client={client}>
            <CharacterSheetScreen id={sheet.id} surfaces={PADS} />
        </QueryClientProvider>
    );
}

const PADS: SurfaceContent = { 'hit-points': HitPointPad, status: StatusPad, rest: RestPad };
