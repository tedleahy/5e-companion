import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import type { CharacterSheet, EndChoice, StandardConditionKey } from '@/api/character-sheet';
import type { StatusWrite } from '@/api/character-sheet-writes';
import type { WriteTarget } from '@/api/character-writer';
import { characterSheetQueryKey } from '@/api/characters';
import { useCharacterWriter } from '@/hooks/use-character-writer';

import { describeFailure } from './describe-failure';
import { effectsOf } from './effects';

/**
 * A character's status as the player last set it, whether or not that's saved yet, and what changes it.
 *
 * @param sheet - The character, whose sheet is in the query cache.
 * @param onAdded - Called with the new effect's id once a condition the player added is saved, on the
 *   first try or a later one.
 */
export function useStatus(sheet: CharacterSheet, onAdded: (effectId: string) => void) {
    const client = useQueryClient();
    const [{ saving, failures }, writer] = useCharacterWriter(sheet.id);
    // The writer finishes a save a moment before the screen gets the new sheet. Read from the cache,
    // so that the old status doesn't show in between.
    const latest = useSyncExternalStore(
        (listener) => client.getQueryCache().subscribe(listener),
        () => client.getQueryData<CharacterSheet>(characterSheetQueryKey(sheet.id)) ?? sheet,
    );
    const { concentration, lock_version } = latest;

    const save = async (write: StatusWrite) => {
        const saved = await writer.submit('status', write);
        if (!saved || write.kind !== 'add_condition') return;
        // The newest is last, after any that the player already had.
        const added = effectsOf(saved, write.key).findLast(({ source }) => source === 'player');
        if (added) onAdded(added.id);
    };
    const changeOf = (effectId: string) => saving[`status/effects/${effectId}`];
    /**
     * The version for another change to an effect. What the player sees may still be saving, so it goes on
     * from that one's. A newer sheet could have something else's change in between.
     */
    const versionFor = (effectId: string) => changeOf(effectId)?.lock_version ?? lock_version;

    const removeEffect = (effect_id: string) =>
        void save({ lock_version: versionFor(effect_id), kind: 'remove_condition', effect_id });
    const setEnd = (effect_id: string, ends: EndChoice) =>
        void save({
            lock_version: versionFor(effect_id),
            kind: 'set_condition_end',
            effect_id,
            ends,
        });

    const failed = (Object.keys(failures) as WriteTarget[]).filter(isShown).map((target) => ({
        target,
        text: describeFailure(failures[target]!, latest),
        retry: () => void save({ ...(failures[target]!.body as StatusWrite), lock_version }),
        dismiss: () => writer.dismissFailure(target),
    }));

    // Any refresh can show that one was saved. Forget it then, or a later change would bring it back.
    useEffect(() => failed.filter(({ text }) => !text).forEach(({ dismiss }) => dismiss()));

    // The player has seen the rest by now. One that comes later is there when Status next opens.
    useEffect(
        () => () =>
            (Object.keys(writer.getState().failures) as WriteTarget[])
                .filter(isShown)
                .forEach(writer.dismissFailure),
        [writer],
    );

    const inspiration = saving['status/inspiration'];
    const exhaustion = saving['status/exhaustion'];

    return {
        inspiration:
            inspiration?.kind === 'set_inspiration' ? inspiration.inspiration : latest.inspiration,
        exhaustion:
            exhaustion?.kind === 'set_exhaustion' ? exhaustion.level : latest.exhaustion_level,
        concentration: concentration && changeOf(concentration.effect_id) ? null : concentration,
        conditions: latest.conditions
            .map((condition) => ({
                ...condition,
                effects: condition.effects.flatMap((effect) => {
                    const change = changeOf(effect.id);
                    if (change?.kind === 'remove_condition') return [];
                    return change?.kind === 'set_condition_end'
                        ? { ...effect, ends: change.ends }
                        : effect;
                }),
            }))
            .filter(({ effects }) => effects.length > 0),

        /** Changes that failed, by target, with what to say of each and what can be done about it. */
        failures: failed.flatMap(({ text, ...failure }) => (text ? { ...failure, text } : [])),

        /** Whether a condition is being added. It has no effect to change or remove until that's saved. */
        isAdding: (key: StandardConditionKey) => saving[`status/conditions/${key}`] !== undefined,

        setInspiration: (value: boolean) =>
            void save({ lock_version, kind: 'set_inspiration', inspiration: value }),

        setExhaustion: (level: number) =>
            void save({ lock_version, kind: 'set_exhaustion', level }),

        /** Adds a condition for the player to end. */
        addCondition: (key: StandardConditionKey) =>
            void save({
                lock_version,
                kind: 'add_condition',
                key,
                ends: { kind: 'by_hand', rounds: null },
            }),

        setEnd,
        removeEffect,

        /** Takes a round off an effect, which removes it on the last. */
        countDown: (effectId: string, rounds: number) =>
            rounds === 1
                ? removeEffect(effectId)
                : setEnd(effectId, { kind: 'rounds', rounds: rounds - 1 }),

        endConcentration: (effect_id: string) =>
            void save({ lock_version, kind: 'end_concentration', effect_id }),
    };
}

/** Whether a failure is Status's to show. Add condition keeps its own, with the name that was typed. */
function isShown(target: WriteTarget) {
    return target.startsWith('status/') && target !== 'status/custom_condition';
}
