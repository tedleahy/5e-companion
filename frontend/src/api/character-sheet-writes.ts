import type { EndChoice, Money, StandardConditionKey } from './character-sheet';

/**
 * The contract for changing a character sheet. `contracts/character-sheet/README.md` has the path of
 * each request, the version and error rules, and how to read the shared examples of them all.
 *
 * Every successful write answers with the complete `CharacterSheet`. Anything the player should be
 * told, such as a spell that ended, is a difference between that sheet and the one before.
 *
 * Amounts are whole numbers from 1 to 999,999, unless their type says otherwise.
 */

/** What every request here carries. */
type Versioned = {
    /** The version of the sheet the player acted on. Any other version is refused with a 409. */
    lock_version: number;
};

/** The body of `PATCH notes`. */
export type NotesWrite = Versioned & {
    /** Kept exactly as typed. Null clears the notes, and so does an empty string. */
    notes: string | null;
};

/** The body of `PATCH resources/:resource_id`. */
export type ResourceWrite = Versioned & {
    /**
     * The uses left afterwards, from 0 to the resource's maximum, or any count from 0 when the
     * maximum is unknown. An unlimited resource can't be changed. Hit dice changed here never heal.
     */
    current: number;
};

/** The body of `POST money`. It changes one coin's balance and never converts between coins. */
export type MoneyWrite = Versioned & {
    kind: 'gain' | 'spend';
    coin: keyof Money;
    amount: number;
};

/**
 * The body of `POST hit_points`.
 *
 * `damage` takes temporary hit points first and stops at 0. `heal` stops at the maximum.
 * `set_temporary` replaces the temporary hit points, and takes an amount of 0 to clear them. Damage
 * needs known current hit points, and healing needs a known maximum too.
 */
export type HitPointsWrite = Versioned & {
    kind: 'damage' | 'heal' | 'set_temporary';
    amount: number;
};

/** The body of `PATCH status`, which makes one change at a time. */
export type StatusWrite = Versioned &
    (
        | { kind: 'set_inspiration'; inspiration: boolean }
        /** `level` is 0 to 6, and 0 removes exhaustion. */
        | { kind: 'set_exhaustion'; level: number }
        /** Always adds an effect of its own, even beside another source of the same condition. */
        | { kind: 'add_condition'; key: StandardConditionKey; ends: EndChoice }
        /** `name` can't be blank. It never brings a rule with it, even when it's a standard name. */
        | { kind: 'add_custom_condition'; name: string; ends: EndChoice }
        | { kind: 'set_condition_end'; effect_id: string; ends: EndChoice }
        /** Takes one round off an effect that ends after some, and removes it on the last. */
        | { kind: 'count_down_round'; effect_id: string }
        | { kind: 'remove_condition'; effect_id: string }
        /** `effect_id` is the sheet's `concentration.effect_id`, so only that spell can end. */
        | { kind: 'end_concentration'; effect_id: string }
    );

/** The body of both `POST rest/preview`, which saves nothing, and `POST rest`, which takes it. */
export type RestWrite = ShortRestWrite | LongRestWrite;

export type ShortRestWrite = Versioned & {
    length: 'short';
    /** Every spend so far, in the order made. Empty rests without spending. */
    hit_dice: HitDiceSpend[];
};

/**
 * Some dice spent together from one pool. Leave both `faces` and `total` null for an estimate, which
 * can be previewed but not confirmed. A pool can be spent from more than once.
 */
export type HitDiceSpend = {
    resource_id: string;
    count: number;
    /** What each die showed, one entry per die and without the modifier. */
    faces: number[] | null;
    /** The dice added up, without the modifier, when they weren't entered one by one. */
    total: number | null;
};

/** A long rest, which needs at least 1 hit point at the start. */
export type LongRestWrite = Versioned & {
    length: 'long';
    /** How many dice each pool gets back, or null for the split the preview proposes. */
    recovery: { resource_id: string; count: number }[] | null;
    /** Whether the character had food and drink. Null until answered, or when not exhausted. */
    ate_and_drank: boolean | null;
};

/** The body of each request that saves something, by its path under the character. */
export type SheetWrites = {
    notes: NotesWrite;
    money: MoneyWrite;
    hit_points: HitPointsWrite;
    status: StatusWrite;
    rest: RestWrite;
    [resource: `resources/${string}`]: ResourceWrite;
};

/** The body of a `POST rest/preview` response. */
export type RestPreview = ShortRestPreview | LongRestPreview;

type RestOutcome = {
    /** The version this was worked out from. Confirming sends it back. */
    lock_version: number;
    /** What would change, in display order. */
    changes: RestChange[];
    /** Effects that would end. */
    ends: { effect_id: string; name: string; detail: string }[];
    /** Effects that would stay, then resources below their maximum that this rest doesn't refill. */
    unchanged: RestUnchanged[];
    /** What the player still has to give before confirming. Empty when the rest can be taken. */
    needs: ('hit_dice_rolls' | 'food_and_drink')[];
};

export type RestChange = {
    /** With `resource_id`, says which row this is when one preview replaces another. */
    kind:
        | 'hit_points'
        | 'temporary_hit_points'
        | 'spell_slots'
        | 'resource'
        | 'hit_dice'
        | 'exhaustion';
    /** For `resource` and `hit_dice`. Null for the rest, including the one row for all spell slots. */
    resource_id: string | null;
    name: string;
    /** The line under the name, such as `2 spent to heal`. */
    detail: string;
    before: number;
    after: number;
};

export type RestUnchanged = {
    kind: 'effect' | 'exhaustion' | 'spell_slots' | 'resource';
    effect_id: string | null;
    resource_id: string | null;
    name: string;
    detail: string;
    /** The uses left, or the exhaustion level. Null for an effect, which shows as active. */
    current: number | null;
    /** Null for an effect, and for a resource whose maximum is unknown. */
    maximum: number | null;
};

export type ShortRestPreview = RestOutcome & {
    length: 'short';
    spending: {
        /** Every hit dice pool, in the sheet's order. */
        pools: {
            resource_id: string;
            name: string;
            /** Sides per die, or null when unknown, which leaves the pool unusable. */
            die: number | null;
            /** Dice left before this rest. */
            available: number;
            /** The Constitution modifier, which each die adds. */
            modifier: number;
        }[];
        /** One per spend in the request, in its order. */
        spends: {
            resource_id: string;
            count: number;
            /** What the whole spend adds to its dice. */
            modifier: number;
            /** Hit points from the dice and modifier, 0 or more, before the maximum caps them. */
            healing: number;
            /** True for the average of the dice, rounded down, because none have been entered. */
            estimated: boolean;
        }[];
    };
};

export type LongRestPreview = RestOutcome & {
    length: 'long';
    recovery: {
        /** Dice coming back across every pool. */
        total: number;
        /** True when they could be split between the pools another way. */
        adjustable: boolean;
        /** The pools with dice missing, largest die first, which is the order dice come back in. */
        pools: {
            resource_id: string;
            name: string;
            die: number | null;
            /** Dice spent, which is the most this pool can get back. */
            missing: number;
            recovered: number;
        }[];
    };
};

/** The body of a refused write or preview. */
export type WriteRefusal = {
    error:
        | {
              code: 'invalid_input';
              /** What to fix, written for the player. */
              message: string;
          }
        /** No valid token. The message is for developers. */
        | { code: 'unauthorized'; message: string }
        | { code: 'stale_version' }
        | { code: 'not_found' };
};
