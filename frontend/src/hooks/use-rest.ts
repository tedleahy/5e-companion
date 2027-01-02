import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { CharacterSheet } from '@/api/character-sheet';
import type {
    HitDiceSpend,
    LongRestPreview,
    RestPreview,
    RestWrite,
    ShortRestPreview,
} from '@/api/character-sheet-writes';
import { characterSheetQueryKey, previewRest } from '@/api/characters';
import { ApiError } from '@/api/client';

import { useCharacterWriter } from './use-character-writer';

export type RestLength = RestWrite['length'];

/** What a rest would do, with the request it was worked out from, which is the one to confirm. */
type Outcome = { body: RestWrite; preview: RestPreview };

/** Dice to spend, as the contract has them, with an id that stays while their number or roll changes. */
export type StagedSpend = HitDiceSpend & { id: number };

/** What the player last saw, to tell them what has changed since. */
type Seen = {
    sheet: CharacterSheet;
    outcome?: Outcome;
    /** Whether the dice they chose have come down since, to what was left. */
    isCut?: boolean;
    /** Whether that took rolls they had accepted. */
    isRollLost?: boolean;
    /** Whether Rails has refused their split since. */
    isSplitDropped?: boolean;
};

/** The state of the Rest screen: the player's choices, and what Rails says they'd do. */
export type Rest = ReturnType<typeof useRest>;

/**
 * Keeps the choices for one rest, previews each with Rails and sends the one the player confirms. A
 * preview belongs to one version of the sheet and one set of choices, so anything newer holds
 * confirmation until its own preview arrives.
 *
 * @param sheet - The character, whose sheet is in the query cache.
 */
export function useRest(sheet: CharacterSheet) {
    const [length, setLength] = useState<RestLength>('short');
    // The accepted rolls are in the order they were made, which is how Rails gets them.
    const [spends, setSpends] = useState<StagedSpend[]>([]);
    const [poolId, pickPool] = useState<string | null>(null);
    // Kept, so that dice can still be rolled and named while there's no preview.
    const [dicePools, setDicePools] = useState<ShortRestPreview['spending']['pools']>([]);
    const [split, setSplit] = useState<Record<string, number> | null>(null);
    const [ateAndDrank, setAteAndDrank] = useState<boolean | null>(null);
    const [isTaken, setIsTaken] = useState(false);
    const [seen, setSeen] = useState<Seen>({ sheet });
    const client = useQueryClient();
    const [{ saving, failures }, writer] = useCharacterWriter(sheet.id);

    const { lock_version } = sheet;
    const fitting = fittingSpends(spends, sheet);
    // Kept, so that the number doesn't go back up by itself when the sheet has more dice again.
    if (fitting !== spends) {
        setSpends(fitting);
        const isRollLost = spends.some((one) => isRolled(one) && !fitting.includes(one));
        setSeen({ ...seen, isCut: true, isRollLost: seen.isRollLost || isRollLost });
    }
    const body: RestWrite =
        length === 'short'
            ? {
                  lock_version,
                  length,
                  // The id is only for this screen.
                  hit_dice: spends.map(({ id: _id, ...spend }) => spend),
              }
            : {
                  lock_version,
                  length,
                  recovery:
                      split &&
                      Object.entries(split).map(([resource_id, count]) => ({ resource_id, count })),
                  ate_and_drank: sheet.exhaustion_level > 0 ? ateAndDrank : null,
              };

    const query = useQuery<Outcome>({
        queryKey: ['characters', 'rest-preview', sheet.id, body],
        queryFn: async ({ signal }) => {
            try {
                return await previewChoices(sheet.id, body, signal);
            } catch (error) {
                // The newer sheet changes the key, so this preview is dropped for its successor.
                if (error instanceof ApiError && error.status === 409) {
                    const queryKey = characterSheetQueryKey(sheet.id);
                    await client.refetchQueries({ queryKey }, { throwOnError: true });
                }
                throw error;
            }
        },
        // A preview is never used again, because only Rails knows whether it's still right.
        gcTime: 0,
        // Keeps the rows in place while the next preview of the same length loads.
        placeholderData: (previous) => (previous?.body.length === length ? previous : undefined),
    });
    const outcome = query.data;
    const pools = outcome?.preview.length === 'short' ? outcome.preview.spending.pools : dicePools;
    if (pools !== dicePools) setDicePools(pools);
    // A change still being saved, such as a slot spent in Play, will make the preview out of date.
    const isSaving = Object.keys(saving).length > 0;
    const isCurrent = query.isSuccess && !query.isPlaceholderData && !query.isFetching && !isSaving;

    // Rails refused the split, and has proposed its own. That one is kept for the same reason.
    if (isCurrent && split && outcome?.body.length === 'long' && !outcome.body.recovery) {
        setSplit(null);
        setSeen({ ...seen, isSplitDropped: true });
    }

    const isUnseen = seen.sheet.lock_version !== lock_version;
    if (isCurrent && !isUnseen && seen.outcome !== outcome) setSeen({ sheet, outcome });
    /** Counts what's on screen as seen, now that the player has acted on it. */
    const acknowledge = () => isCurrent && setSeen({ sheet, outcome });

    // The player has seen it by now. One that comes later shows on the sheet.
    useEffect(() => () => writer.dismissFailure('rest'), [writer]);

    const recovering = (outcome?.preview as LongRestPreview | undefined)?.recovery?.pools ?? [];
    // The split moves at once, before its preview.
    const recovered = Object.fromEntries(
        recovering.map(({ resource_id, recovered: count }) => [
            resource_id,
            (query.isPlaceholderData ? split?.[resource_id] : undefined) ?? count,
        ]),
    );

    return {
        sheet,
        length,
        setLength,
        /** The hit dice pool the player picked, or null before they have. */
        poolId,
        pickPool,
        /**
         * The dice to spend, never more than the sheet has left. A pool has one for each accepted roll, and
         * one for the dice without a roll. A spend stays the same object until it changes.
         */
        spends,
        /** What Rails last said of every hit dice pool. Empty until it has answered. */
        dicePools,
        /** The rest as the player has chosen it, before Rails has accepted it. */
        body,
        split,
        /** What the rest would do. While `isCurrent` is false it's for an older choice or sheet. */
        preview: query.isError ? undefined : outcome?.preview,
        isCurrent,
        /** Why there's no preview. */
        error: query.error,
        retry: () => void query.refetch(),
        /** How many dice each pool gets back on a long rest, by resource id. */
        recovered,
        ateAndDrank,
        /** What the player last saw, when the sheet has changed since. */
        seen: isUnseen ? seen : null,
        failure: failures.rest,
        isResting: saving.rest !== undefined,
        /** True once the rest is saved, which is when to close. */
        isTaken,

        /** Chooses how many of a pool's dice to spend. Any without a roll still need one. */
        setDice(resource_id: string, count: number) {
            acknowledge();
            setSpends(withDice(spends, resource_id, count));
        },

        /**
         * Gives some dice what they rolled, which only the rest itself saves.
         *
         * @param spend - One of `spends`. A roll it has already is replaced, and a first one goes last.
         * @param roll - Every face, or the total.
         */
        acceptRoll(spend: StagedSpend, roll: Pick<HitDiceSpend, 'faces' | 'total'>) {
            const accepted = { ...spend, ...roll };
            // A change to the sheet that came while the roll covered Rest hasn't been seen yet.
            setSpends(
                isRolled(spend)
                    ? spends.map((one) => (one === spend ? accepted : one))
                    : [...spends.filter((one) => one !== spend), accepted],
            );
        },

        acknowledge,

        /** Takes a recovered die from one pool and gives it to another. */
        moveDie(from: string, to: string) {
            acknowledge();
            setSplit({ ...recovered, [from]: recovered[from] - 1, [to]: recovered[to] + 1 });
        },

        answer(answer: boolean) {
            acknowledge();
            setAteAndDrank(answer);
        },

        dismissFailure() {
            writer.dismissFailure('rest');
            acknowledge();
        },

        /** Sends the rest on screen, once. Call it only while `isCurrent`. */
        async take() {
            if (await writer.submit('rest', outcome!.body)) return setIsTaken(true);

            const { rest: failure } = writer.getState().failures;
            const now = client.getQueryData<CharacterSheet>(characterSheetQueryKey(sheet.id));
            // A newer sheet gets a new preview by itself.
            if (failure?.reason !== 'refused' && now?.lock_version === lock_version) {
                void query.refetch();
            }
        },
    };
}

/**
 * Previews a rest. A split that Rails refuses is left out, because only Rails knows how many dice come
 * back. If that wasn't why, it refuses again and says so.
 */
async function previewChoices(id: string, body: RestWrite, signal: AbortSignal): Promise<Outcome> {
    try {
        return { body, preview: await previewRest(id, body, signal) };
    } catch (error) {
        const isRefused = error instanceof ApiError && error.status === 422;
        if (!isRefused || body.length === 'short' || !body.recovery) throw error;

        return previewChoices(id, { ...body, recovery: null }, signal);
    }
}

/** Whether some dice have a roll, and not just a number. */
export function isRolled({ faces, total }: HitDiceSpend): boolean {
    return faces !== null || total !== null;
}

/** How many of a pool's dice are being spent, or only those with a roll. */
export function countDice(spends: HitDiceSpend[], resource_id: string, onlyRolled = false): number {
    return spends
        .filter((one) => one.resource_id === resource_id && (!onlyRolled || isRolled(one)))
        .reduce((sum, one) => sum + one.count, 0);
}

/**
 * Sets how many of a pool's dice to spend. Its rolls are kept while there's a die for each, and the rest
 * have no roll yet. Below that they all go, because only the player could say which to drop.
 */
function withDice(spends: StagedSpend[], resource_id: string, count: number): StagedSpend[] {
    const rolled = countDice(spends, resource_id, true);
    const keepsRolls = count >= rolled;
    const unrolled = count - (keepsRolls ? rolled : 0);
    const kept = spends.filter(
        (one) => one.resource_id !== resource_id || (keepsRolls && isRolled(one)),
    );
    if (unrolled === 0) return kept;

    const before = spends.find((one) => one.resource_id === resource_id && !isRolled(one));
    const id = before?.id ?? Math.max(0, ...spends.map((one) => one.id)) + 1;
    return [...kept, { id, resource_id, count: unrolled, faces: null, total: null }];
}

/** The dice chosen, cut down to what each pool has left. The same list when they all fit. */
function fittingSpends(spends: StagedSpend[], { resources }: CharacterSheet): StagedSpend[] {
    return spends.reduce((fitting, { resource_id }) => {
        const left = resources.find(({ id }) => id === resource_id)?.current ?? 0;
        return countDice(fitting, resource_id) > left
            ? withDice(fitting, resource_id, left)
            : fitting;
    }, spends);
}
