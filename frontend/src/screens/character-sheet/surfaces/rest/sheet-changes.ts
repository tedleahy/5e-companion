import type { CharacterSheet } from '@/api/character-sheet';
import type { RestChange, RestUnchanged } from '@/api/character-sheet-writes';

/**
 * Says what changed on a sheet that matters to a rest, such as `Hit dice went from 4 to 3.` Empty when
 * nothing did.
 *
 * @param before - The sheet the player last saw.
 * @param now - The same character's newer sheet.
 */
export function describeSheetChanges(before: CharacterSheet, now: CharacterSheet): string {
    const then = numbers(before);
    const changed = numbers(now).flatMap(({ key, name, value }) => {
        const old = then.find((one) => one.key === key)?.value;
        return old === undefined || old === value
            ? []
            : [`${name} went from ${old ?? 'unknown'} to ${value ?? 'unknown'}.`];
    });
    if (effects(before) !== effects(now)) changed.push('The active effects are different.');
    return changed.join(' ');
}

/** What a preview's row counts from on a sheet, or undefined for an effect or a resource that's new. */
export function startOfRow(
    { kind, resource_id }: RestChange | RestUnchanged,
    sheet: CharacterSheet,
): number | null | undefined {
    if (kind === 'spell_slots') {
        return sheet.resources
            .filter((resource) => resource.kind === 'spell_slots')
            .reduce((sum, { current }) => sum + current, 0);
    }
    return numbers(sheet).find(({ key }) => key === (resource_id ?? kind))?.value;
}

/** Everything a rest can count from or to. A preview's row has the same `kind` or `resource_id`. */
function numbers({ hit_points, exhaustion_level, resources }: CharacterSheet) {
    return [
        { key: 'hit_points', name: 'Hit points', value: hit_points.current },
        { key: 'maximum', name: 'Maximum hit points', value: hit_points.maximum },
        { key: 'temporary_hit_points', name: 'Temporary hit points', value: hit_points.temporary },
        ...resources.map(({ id, name, current }) => ({ key: id, name, value: current })),
        { key: 'exhaustion', name: 'Exhaustion', value: exhaustion_level },
    ];
}

/** What's active, as text to compare. */
const effects = ({ concentration, conditions }: CharacterSheet) =>
    JSON.stringify([concentration, conditions]);
