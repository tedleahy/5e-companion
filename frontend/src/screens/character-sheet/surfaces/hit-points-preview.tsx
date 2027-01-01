import type { ReactNode } from 'react';
import { Text } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { HitPointsWrite } from '@/api/character-sheet-writes';
import { firstName } from '@/characters/display';
import { readAmount } from '@/components/amount-pad';
import { fonts } from '@/theme';

export type HitPointKind = HitPointsWrite['kind'];

type Preview = {
    /** What the change will do, or what there is now. */
    note: ReactNode;
    /** Why this can't be applied, when the player can't tell from the note. */
    problem?: string;
    /** The button's label. */
    action: string;
    canApply: boolean;
};

/**
 * Says what a change to hit points will do, by the rules Rails applies. It's only a preview. Once the
 * change is saved, show the sheet that comes back.
 *
 * @param kind - What the player is doing.
 * @param text - The amount as entered.
 * @param sheet - The character as the sheet has them now.
 * @param endedSpell - The spell that ended when the character dropped to 0, if the player saw it end.
 */
export function previewChange(
    kind: HitPointKind,
    text: string,
    sheet: CharacterSheet,
    endedSpell?: string,
): Preview {
    const amount = readAmount(text);
    const { current, maximum, temporary } = sheet.hit_points;
    const name = firstName(sheet.name);
    const isTemporary = kind === 'set_temporary';
    const action = amount ? actionLabel(kind, amount) : 'Enter an amount';
    const now = `${name} has ${hitPointsText(sheet)}.`;
    /** What to show when it can't be applied, or would change nothing. */
    const blocked = (note: string, problem?: string) => ({
        note,
        problem,
        action,
        canApply: false,
    });

    if (!isTemporary && current === null) {
        const change = kind === 'damage' ? 'Damage' : 'Healing';
        return blocked(
            now,
            `${change} needs current hit points, and this character's aren't recorded.`,
        );
    }
    if (kind === 'heal' && maximum === null) {
        return blocked(now, "Healing needs a maximum, and this character's isn't recorded.");
    }
    if (amount === null || (amount === 0 && text !== '' && !isTemporary)) {
        return blocked(now, `Enter a whole number from ${isTemporary ? 0 : 1} to 999,999.`);
    }

    if (isTemporary) {
        const has = `${name} has ${temporaryText(temporary)}.`;
        if (amount === temporary) {
            return blocked(amount ? `${name} already has ${temporaryText(amount)}.` : has);
        }
        return amount === 0
            ? {
                  note: `${has} Enter a new amount, or clear them.`,
                  action: 'Clear temporary hit points',
                  canApply: true,
              }
            : { note: temporaryNote(name, amount, temporary), action, canApply: true };
    }
    if (amount === 0) return blocked(now);

    if (kind === 'damage') {
        if (current === 0 && temporary === 0) return blocked(`${name} is already at 0 hit points.`);
        return { note: damageNote(name, amount, sheet), action, canApply: true };
    }
    if (current === maximum) {
        return blocked(`${name} is already at the maximum of ${maximum} hit points.`);
    }
    return { note: healingNote(name, amount, sheet, endedSpell), action, canApply: true };
}

function actionLabel(kind: HitPointKind, amount: number) {
    if (kind === 'damage') return `Apply ${amount} damage`;
    return kind === 'heal' ? `Heal ${amount}` : `Set ${amount} temporary`;
}

function temporaryNote(name: string, amount: number, temporary: number) {
    if (temporary === 0) return `${name} gets ${temporaryText(amount)}.`;
    const verb = amount === 1 ? 'replaces' : 'replace';
    return `${temporaryText(amount)} ${verb} the ${temporary} ${name} has. They never add up.`;
}

function damageNote(name: string, amount: number, sheet: CharacterSheet) {
    const { maximum, temporary } = sheet.hit_points;
    const current = sheet.hit_points.current!;
    const absorbed = Math.min(amount, temporary);
    const end = Math.max(current - (amount - absorbed), 0);
    const drops = end === 0 && current > 0;
    const spell = sheet.concentration?.name;

    return (
        <>
            {temporary > 0 &&
                `The ${temporaryText(temporary)} ${temporary === 1 ? 'takes' : 'take'} ${
                    absorbed === amount ? 'it all' : `the first ${absorbed}`
                }. `}
            {name} {drops ? 'drops to' : end === current ? 'stays on' : 'ends on'}{' '}
            <OutOf current={end} maximum={maximum} />
            {temporary > 0 && ` with ${temporary - absorbed || 'none'} temporary`}
            {drops && ' and falls unconscious'}
            {spell && !drops && `, then makes a concentration save for ${spell}`}.
            {spell && drops && ` Concentration on ${spell} ends.`}
        </>
    );
}

function healingNote(name: string, amount: number, sheet: CharacterSheet, endedSpell?: string) {
    const maximum = sheet.hit_points.maximum!;
    const current = sheet.hit_points.current!;
    const end = Math.min(current + amount, maximum);
    const lost = current + amount - end;
    // Healing only ends the Unconscious that came from dropping to 0.
    const sources = sheet.conditions.find(({ key }) => key === 'unconscious')?.effects ?? [];
    const wakes = sources.length > 0 && sources.every(({ source }) => source === 'zero_hit_points');

    return (
        <>
            {name} {wakes ? 'wakes on' : 'ends on'} <OutOf current={end} maximum={maximum} />
            {lost > 0 && `, so ${lost} of the ${amount} ${lost === 1 ? 'is' : 'are'} lost`}.
            {endedSpell && ` ${endedSpell} doesn't come back.`}
        </>
    );
}

/** `29/44` with the first number in bold, or `29 hit points` when the maximum isn't recorded. */
function OutOf({ current, maximum }: { current: number; maximum: number | null }) {
    return (
        <>
            <Text style={{ fontFamily: fonts.bold }}>{current}</Text>
            {maximum === null ? ' hit points' : `/${maximum}`}
        </>
    );
}

/** A character's hit points as a sentence has them, such as `31/44 hit points, 5 temporary`. */
export function hitPointsText({ hit_points }: CharacterSheet): string {
    const { current, maximum, temporary } = hit_points;
    if (current === null) return temporaryText(temporary);
    const total = maximum === null ? '' : `/${maximum}`;
    return `${current}${total} hit points${temporary > 0 ? `, ${temporary} temporary` : ''}`;
}

/** An amount of temporary hit points in words, such as `1 temporary hit point`. */
export function temporaryText(amount: number): string {
    return `${amount || 'no'} temporary hit ${amount === 1 ? 'point' : 'points'}`;
}
