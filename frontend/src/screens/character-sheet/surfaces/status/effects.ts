import type { ActiveCondition, ConditionEffect } from '@/api/character-sheet';
import type { StatusWrite } from '@/api/character-sheet-writes';

import { STANDARD_CONDITIONS } from './standard-conditions';

type WithConditions = { conditions: ActiveCondition[] };

/** What a condition comes from, or nothing when it isn't active. */
export function effectsOf({ conditions }: WithConditions, key: string): ConditionEffect[] {
    return conditions.find((condition) => condition.key === key)?.effects ?? [];
}

/** What the player enters for a condition of their own. */
export type CustomCondition = Pick<
    Extract<StatusWrite, { kind: 'add_custom_condition' }>,
    'name' | 'ends'
>;

/** A custom name without the spaces that Rails takes out, so that it can be found on the sheet. */
export function tidyName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
}

/** The custom conditions with a name, oldest first. The sheet lists them as one, whatever their case. */
export function customEffects({ conditions }: WithConditions, name: string): ConditionEffect[] {
    return conditions
        .filter((condition) => lowercase(condition.name) === lowercase(name))
        .filter(({ key }) => !STANDARD_CONDITIONS.some((standard) => standard.key === key))
        .flatMap(({ effects }) => effects);
}

/** Lowercases each letter alone, as Rails does. Together, a capital sigma would depend on its place in the word. */
const lowercase = (name: string) => Array.from(name, (letter) => letter.toLowerCase()).join('');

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
