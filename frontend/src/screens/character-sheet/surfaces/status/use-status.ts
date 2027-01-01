import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import type {
    CharacterSheet,
    ConditionEffect,
    EndChoice,
    StandardConditionKey,
} from '@/api/character-sheet';
import type { StatusWrite } from '@/api/character-sheet-writes';
import type { WriteTarget } from '@/api/character-writer';
import { characterSheetQueryKey } from '@/api/characters';
import { useCharacterWriter } from '@/hooks/use-character-writer';

import { describeFailure } from './describe-failure';
import { customEffects, effectsOf, tidyName, type CustomCondition } from './effects';

/**
 * A character's status as the player last set it, whether or not that's saved yet, and what changes it.
 *
 * @param sheet - The character, whose sheet is in the query cache.
 * @param onAdded - Called with the new effect's id once a condition the player added is saved, or found to
 *   have been, and with the name if it's a custom one.
 */
export function useStatus(
    sheet: CharacterSheet,
    onAdded: (effectId: string, customName?: string) => void,
) {
    const client = useQueryClient();
    const [{ saving, failures }, writer] = useCharacterWriter(sheet.id);
    // The writer finishes a save a moment before the screen gets the new sheet. Read from the cache,
    // so that the old status doesn't show in between.
    const latest = useSyncExternalStore(
        (listener) => client.getQueryCache().subscribe(listener),
        () => client.getQueryData<CharacterSheet>(characterSheetQueryKey(sheet.id)) ?? sheet,
    );
    const { concentration, lock_version } = latest;

    const save = (write: StatusWrite) => writer.submit('status', write);
    const findAdded = (write: StatusWrite) => {
        const isCustom = write.kind === 'add_custom_condition';
        let effects: ConditionEffect[] = [];
        if (isCustom) effects = customEffects(latest, write.name);
        if (write.kind === 'add_condition') effects = effectsOf(latest, write.key);
        // The newest is last, after any that the player already had.
        const added = effects.findLast(({ source }) => source === 'player');
        if (added) onAdded(added.id, isCustom ? write.name : undefined);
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
    useEffect(() =>
        failed
            .filter(({ text }) => !text)
            .forEach(({ target, dismiss }) => {
                dismiss();
                findAdded(failures[target]!.body as StatusWrite);
            }),
    );

    // Watched, not waited for, because Status may have closed and opened again since the change was made.
    const lastSaving = useRef(saving);
    useEffect(() => {
        for (const target of (Object.keys(lastSaving.current) as WriteTarget[]).filter(isShown)) {
            const isSaved = !saving[target] && !failures[target];
            if (isSaved) findAdded(lastSaving.current[target] as StatusWrite);
        }
        lastSaving.current = saving;
    });

    // The player has seen the rest by now. One that comes later is there when Status next opens, and so is a
    // custom condition's, because it has the name that was typed.
    useEffect(
        () => () =>
            (Object.keys(writer.getState().failures) as WriteTarget[])
                .filter((target) => isShown(target) && target !== 'status/custom_condition')
                .forEach(writer.dismissFailure),
        [writer],
    );

    const savingCustom = saving['status/custom_condition'];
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

        /** Whether a custom condition is being added. */
        isAddingCustom: savingCustom !== undefined,

        /** The custom condition that's being added, or that failed to be, if there is one. */
        pendingCustom: (savingCustom ?? failures['status/custom_condition']?.body) as
            CustomCondition | undefined,

        addCustomCondition: ({ name, ends }: CustomCondition) =>
            void save({ lock_version, kind: 'add_custom_condition', name: tidyName(name), ends }),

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

function isShown(target: WriteTarget) {
    return target.startsWith('status/');
}
