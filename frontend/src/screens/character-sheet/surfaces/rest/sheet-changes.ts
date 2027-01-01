import type { CharacterSheet } from '@/api/character-sheet';

/**
 * Says what changed on a sheet that matters to a rest, such as `Hit dice went from 4 to 3.` Empty when
 * nothing did.
 *
 * @param before - The sheet the player last saw.
 * @param now - The same character's newer sheet.
 */
export function describeSheetChanges(before: CharacterSheet, now: CharacterSheet): string {
    const then = numbers(before);
    const changed = numbers(now).flatMap(({ id, name, value }) => {
        const old = then.find((one) => one.id === id)?.value;
        return old === undefined || old === value
            ? []
            : [`${name} went from ${old ?? 'unknown'} to ${value ?? 'unknown'}.`];
    });
    if (effects(before) !== effects(now)) changed.push('The active effects are different.');
    return changed.join(' ');
}

/** Everything a rest can count from or to. */
function numbers({ hit_points, exhaustion_level, resources }: CharacterSheet) {
    return [
        { id: 'current', name: 'Hit points', value: hit_points.current },
        { id: 'maximum', name: 'Maximum hit points', value: hit_points.maximum },
        { id: 'temporary', name: 'Temporary hit points', value: hit_points.temporary },
        ...resources.map(({ id, name, current }) => ({
            id: `resource ${id}`,
            name,
            value: current,
        })),
        { id: 'exhaustion', name: 'Exhaustion', value: exhaustion_level },
    ];
}

/** What's active, as text to compare. */
const effects = ({ concentration, conditions }: CharacterSheet) =>
    JSON.stringify([concentration, conditions]);
