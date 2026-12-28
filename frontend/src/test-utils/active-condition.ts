import type { ActiveCondition } from '@/api/character-sheet';

/** A condition the player added once and ends by hand. */
export function activeCondition(key: string, name: string): ActiveCondition {
    return {
        key,
        name,
        instances: 1,
        effects: [
            {
                id: `effect-${key}`,
                source: 'player',
                source_name: null,
                ends: { kind: 'by_hand', rounds: null },
            },
        ],
    };
}
