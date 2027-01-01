import type { ActiveCondition, ConditionEffect } from '@/api/character-sheet';

type WithConditions = { conditions: ActiveCondition[] };

/** What a condition comes from, or nothing when it isn't active. */
export function effectsOf({ conditions }: WithConditions, key: string): ConditionEffect[] {
    return conditions.find((condition) => condition.key === key)?.effects ?? [];
}

/** An effect with its condition's key and name. */
export type NamedEffect = { key: string; name: string; effect: ConditionEffect };

/** Every effect, with those of one condition together. */
export function allEffects({ conditions }: WithConditions): NamedEffect[] {
    return conditions.flatMap(({ key, name, effects }) =>
        effects.map((effect) => ({ key, name, effect })),
    );
}

export function findEffect(sheet: WithConditions, id: string) {
    return allEffects(sheet).find(({ effect }) => effect.id === id);
}

/** How long an effect lasts, in the rest preview's words, as they follow `lasts`. */
export function endText({ kind, rounds }: ConditionEffect['ends']): string {
    switch (kind) {
        case 'rounds':
            return `${rounds} ${rounds === 1 ? 'round' : 'rounds'}`;
        case 'any_rest':
            return 'until any rest';
        case 'long_rest':
            return 'until a long rest';
        case 'by_hand':
            return 'until you end it';
        case 'automatic':
            return 'until it ends on its own';
    }
}
