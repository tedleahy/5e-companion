import type { CharacterSheet } from '@/api/character-sheet';
import type { HitDiceSpend, ShortRestPreview } from '@/api/character-sheet-writes';
import { firstName } from '@/characters/display';
import { readAmount } from '@/components/amount-pad';
import type { StagedSpend } from '@/hooks/use-rest';

/** A pool of hit dice, as Rails' preview describes it. */
export type DicePool = ShortRestPreview['spending']['pools'][number];

/** The most dice with a face each. More are added up into one total. */
const MAX_FACES = 4;

/** A roll the player is making or changing, before they accept it. */
export type RollDraft = {
    /** The dice it's for, which is the very object in the rest's `spends`. */
    spend: StagedSpend;
    /** Sides per die. */
    die: number;
    /** The Constitution modifier, which each die adds. */
    modifier: number;
    /** Where the dice were rolled. Null while changing a roll, because the contract doesn't keep it. */
    source: 'app' | 'table' | null;
    /** What each die shows, or null until it's entered. Empty when there's one total instead. */
    faces: (number | null)[];
    /** The dice added up, as entered. */
    total: string;
    /** Which die the next face is for. Null until the player taps one, when they all have a face. */
    active: number | null;
};

/**
 * Starts a roll. In the app the dice land at once, and at the table they start empty.
 *
 * @param spend - The dice to roll, or an accepted roll to change.
 * @param pool - Their pool, whose die Rails knows.
 * @param source - Where the dice are rolled, or null to change what's been accepted.
 */
export function startRoll(
    spend: StagedSpend,
    { die, modifier }: DicePool,
    source: RollDraft['source'],
): RollDraft {
    const draft = { spend, die: die!, modifier, source, faces: [], total: '', active: null };
    const { count } = spend;
    if (source === null) {
        return { ...draft, faces: spend.faces ?? [], total: String(spend.total ?? '') };
    }

    const hasFaces = count <= MAX_FACES;
    if (source === 'table') {
        return hasFaces ? { ...draft, faces: Array(count).fill(null), active: 0 } : draft;
    }

    const faces = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * die!));
    return hasFaces ? { ...draft, faces } : { ...draft, total: String(add(faces)) };
}

/** Gives the active die a face, then moves to the next one without. After the last it stays put. */
export function enterFace(draft: RollDraft, face: number): RollDraft {
    const faces = draft.faces.map((old, index) => (index === draft.active ? face : old));
    const next = faces.indexOf(null);
    return { ...draft, faces, active: next < 0 ? draft.active : next };
}

/** What some dice show, as the contract takes it. */
type Reading = Pick<HitDiceSpend, 'faces' | 'total'>;

/** Reads a roll. Null until it's complete and possible. */
export function readRoll({ spend: { count }, die, faces, total }: RollDraft): Reading | null {
    if (faces.length > 0) {
        const shown = faces.filter((face) => face !== null);
        return shown.length === count ? { faces: shown, total: null } : null;
    }
    const amount = readAmount(total);
    return amount !== null && amount >= count && amount <= count * die
        ? { faces: null, total: amount }
        : null;
}

/**
 * What a roll heals before the maximum caps it, which is never less than 0. Rails' preview has this
 * once the roll is staged.
 *
 * @param spend - The dice and what they show. Without a roll, they count as 0.
 * @param modifier - The Constitution modifier, which each die adds.
 */
export function healingOf({ count, faces, total }: HitDiceSpend, modifier: number): number {
    return Math.max((faces ? add(faces) : (total ?? 0)) + count * modifier, 0);
}

/** Writes some dice and their modifier, such as `2d8 + 4`. */
export function diceText(count: number, { die, modifier }: Pick<DicePool, 'die' | 'modifier'>) {
    return `${count}d${die}${signed(count * modifier)}`;
}

/** What the roll screen says about a roll. */
type RollText = {
    /** The dice and modifier, such as `5 + ? + 4`. */
    sum: string;
    /** What they come to, or null until the roll is complete. */
    result: number | null;
    /** What the roll will heal. Empty until it's complete. */
    lead: string;
    detail: string;
    /** The button's label, which names what's missing. */
    action: string;
};

/**
 * Describes a roll as it stands.
 *
 * @param draft - The roll.
 * @param reading - What `readRoll` makes of it.
 * @param sheet - The character, as they are before the rest.
 * @param staged - What the other accepted rolls heal, in hit points.
 */
export function describeRoll(
    draft: RollDraft,
    reading: Reading | null,
    sheet: CharacterSheet,
    staged: number,
): RollText {
    const { spend, die, modifier, faces, total, active } = draft;
    const { count } = spend;
    const bonus = count * modifier;
    const shown = faces.length > 0 ? faces.map((face) => face ?? '?').join(' + ') : total || '?';
    const sum = shown + signed(bonus);

    if (!reading) {
        const missing = { sum, result: null, lead: '' };
        const added =
            bonus === 0
                ? ''
                : bonus > 0
                  ? ` The +${bonus} is added for you.`
                  : ` The −${-bonus} is taken off for you.`;
        if (faces.length > 0) {
            const which = count === 1 ? '' : `${ORDINALS[active!].toLowerCase()} `;
            const every = count === 2 ? 'both dice' : 'every die';
            return {
                ...missing,
                detail: `Tap what the ${which}die shows.${added}`,
                action: count === 1 ? 'Enter the die' : `Enter ${every}`,
            };
        }
        return total.trim() === ''
            ? {
                  ...missing,
                  detail: `Add up the ${count} dice and enter the total.${added}`,
                  action: 'Enter the total',
              }
            : {
                  ...missing,
                  detail: `${count}d${die} adds up to between ${count} and ${count * die}.`,
                  action: `Enter ${count} to ${count * die}`,
              };
    }

    const name = firstName(sheet.name);
    const { current, maximum } = sheet.hit_points;
    const complete = {
        sum,
        result: add(reading.faces ?? [reading.total!]) + bonus,
        action: 'Use this roll',
    };
    // Rails won't heal without them either, and Rest says so once the roll is staged.
    if (current === null || maximum === null) {
        return {
            ...complete,
            lead: '',
            detail: `${name}'s current and maximum hit points aren't both recorded, so there's no telling what this would heal.`,
        };
    }

    const healing = healingOf({ ...spend, ...reading }, modifier);
    const room = Math.max(maximum - current - staged, 0);
    const lost = Math.max(healing - room, 0);
    const outcome =
        room === 0
            ? `is ${staged > 0 ? '' : 'already '}at the maximum of ${maximum}${lost > 0 ? `, so the full ${lost} is lost` : ''}.`
            : lost > 0
              ? `reaches the maximum of ${maximum}, so ${lost} of the ${healing} ${
                    lost === 1 ? 'is' : 'are'
                } lost.`
              : healing + staged === 0
                ? `stays at ${current}.`
                : `goes from ${current} to ${current + staged + healing}.`;
    return {
        ...complete,
        lead: `Heals ${healing - lost} when you take the short rest.`,
        detail: `${staged > 0 ? "Counting what you've already rolled, " : ''}${name} ${outcome}`,
    };
}

/** What each die is called, when there are several. */
export const ORDINALS = ['First', 'Second', 'Third', 'Fourth'];

const add = (numbers: number[]) => numbers.reduce((sum, one) => sum + one, 0);

/** A modifier after something it's added to, or nothing for 0. */
const signed = (bonus: number) =>
    bonus === 0 ? '' : ` ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}`;
