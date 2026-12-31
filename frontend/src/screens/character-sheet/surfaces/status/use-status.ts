import { useQueryClient } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';

import type {
    ActiveCondition,
    CharacterSheet,
    ConditionEffect,
    EndChoice,
    StandardConditionKey,
} from '@/api/character-sheet';
import type { StatusWrite } from '@/api/character-sheet-writes';
import type { CharacterWriterState } from '@/api/character-writer';
import { characterSheetQueryKey } from '@/api/characters';
import { useCharacterWriter } from '@/hooks/use-character-writer';

/** One change to status, without the version that goes with it. */
type StatusChange = StatusWrite extends infer Write
    ? Write extends unknown
        ? Omit<Write, 'lock_version'>
        : never
    : never;

/** The rounds that each effect being counted down is going to, by its id. */
type CountedTo = Readonly<Record<string, number>>;

/**
 * A character's status as the player last set it, whether or not that's saved yet, and what changes it.
 *
 * @param sheet - The character, whose sheet is in the query cache.
 */
export function useStatus(sheet: CharacterSheet) {
    const client = useQueryClient();
    const [{ saving }, writer] = useCharacterWriter(sheet.id);
    const [countedTo, setCountedTo] = useState<CountedTo>({});
    // The writer finishes a save a moment before the screen gets the new sheet. Read from the cache,
    // so that the old status doesn't show in between.
    const latest = useSyncExternalStore(
        (listener) => client.getQueryCache().subscribe(listener),
        () => client.getQueryData<CharacterSheet>(characterSheetQueryKey(sheet.id)) ?? sheet,
    );

    const inspiration = saving['status/inspiration'];
    const exhaustion = saving['status/exhaustion'];
    const { concentration } = latest;
    const conditions = shownConditions(latest.conditions, saving, countedTo);

    const submit = (change: StatusChange, lock_version = latest.lock_version) =>
        writer.submit('status', { ...change, lock_version } as StatusWrite);

    /**
     * Changes one effect. What the player sees may still be saving, so another change to it goes on from
     * the version that one was made on. A newer sheet could have something else's change in between.
     */
    const changeEffect = (change: StatusChange & { effect_id: string }) =>
        void submit(change, saving[`status/effects/${change.effect_id}`]?.lock_version);

    return {
        inspiration:
            inspiration?.kind === 'set_inspiration' ? inspiration.inspiration : latest.inspiration,
        exhaustion:
            exhaustion?.kind === 'set_exhaustion' ? exhaustion.level : latest.exhaustion_level,
        concentration:
            concentration && saving[`status/effects/${concentration.effect_id}`]
                ? null
                : concentration,
        conditions,

        /** Whether a condition is being added. It has no effect to change or remove until that's saved. */
        isAdding: (key: StandardConditionKey) => saving[`status/conditions/${key}`] !== undefined,

        setInspiration: (value: boolean) =>
            void submit({ kind: 'set_inspiration', inspiration: value }),

        setExhaustion: (level: number) => void submit({ kind: 'set_exhaustion', level }),

        /** Adds a condition for the player to end. Resolves to its new effect's id, or null if it failed. */
        async addCondition(key: StandardConditionKey) {
            const ends = { kind: 'by_hand', rounds: null } as const;
            const saved = await submit({ kind: 'add_condition', key, ends });
            const added = saved?.conditions
                .find((condition) => condition.key === key)
                // The newest is last, after any that the player already had.
                ?.effects.findLast(({ source }) => source === 'player');
            return added?.id ?? null;
        },

        setEnd: (effect_id: string, ends: EndChoice) =>
            changeEffect({ kind: 'set_condition_end', effect_id, ends }),

        /** Takes a round off an effect, which removes it on the last. */
        countDown(effect_id: string, rounds: number) {
            // A second tap while the first is being saved is the same tap, so it doesn't count again.
            if (saving[`status/effects/${effect_id}`]?.kind === 'count_down_round') return;

            setCountedTo((now) => ({ ...now, [effect_id]: rounds - 1 }));
            changeEffect({ kind: 'count_down_round', effect_id });
        },

        removeEffect: (effect_id: string) => changeEffect({ kind: 'remove_condition', effect_id }),

        endConcentration: (effect_id: string) =>
            changeEffect({ kind: 'end_concentration', effect_id }),
    };
}

/** The sheet's conditions with the changes being saved already made to their effects. */
function shownConditions(
    conditions: ActiveCondition[],
    saving: CharacterWriterState['saving'],
    countedTo: CountedTo,
): ActiveCondition[] {
    const shown = ({ id, ends, ...effect }: ConditionEffect): ConditionEffect[] => {
        const change = saving[`status/effects/${id}`];
        switch (change?.kind) {
            case 'remove_condition':
                return [];
            case 'set_condition_end':
                return [{ ...effect, id, ends: change.ends }];
            case 'count_down_round': {
                // Not worked out from the sheet, which can already have the round taken off. It's only
                // unknown when Status has been closed and opened again since.
                const rounds = countedTo[id] ?? (ends.rounds ?? 1) - 1;
                return rounds > 0 ? [{ ...effect, id, ends: { kind: 'rounds', rounds } }] : [];
            }
            default:
                return [{ ...effect, id, ends }];
        }
    };

    return conditions
        .map((condition) => ({ ...condition, effects: condition.effects.flatMap(shown) }))
        .filter(({ effects }) => effects.length > 0);
}
