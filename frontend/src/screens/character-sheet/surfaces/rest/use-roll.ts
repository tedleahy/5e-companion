import { useRef, useState } from 'react';
import type { ViewInstance } from 'react-native';

import type { HitDiceSpend } from '@/api/character-sheet-writes';
import type { Rest } from '@/hooks/use-rest';

import { startRoll, type DicePool, type RollDraft } from './roll';

/** The roll that's open over Rest, and how to open one. */
export type Roll = ReturnType<typeof useRoll>;

/**
 * Keeps the roll that's open over Rest, above its container, so that it survives crossing 720. It closes
 * by itself once its dice are no longer the ones being spent: when it's accepted, or when the sheet no
 * longer has that many.
 *
 * @param rest - The rest it's for.
 */
export function useRoll(rest: Rest) {
    const [draft, setDraft] = useState<RollDraft | null>(null);
    const buttons = useRef<Record<string, ViewInstance | null>>({});
    const openedBy = useRef('');
    // Accepting a roll puts Change in place of the button that opened it, so this looks when it's asked.
    const [returnFocusTo] = useState(() => ({
        get current() {
            const [index, source] = openedBy.current.split('/');
            return buttons.current[`${index}/change`] ?? buttons.current[`${index}/${source}`];
        },
    }));

    const isGone = draft !== null && !rest.spends.includes(draft.spend);
    if (isGone) setDraft(null);

    return {
        draft: isGone ? null : draft,
        setDraft,
        close: () => setDraft(null),
        /** What gets focus once the roll has closed. Null when none of its buttons are left. */
        returnFocusTo,

        /**
         * The props of a button that opens a roll.
         *
         * @param spend - One of the rest's `spends`.
         * @param pool - The pool it's from.
         * @param source - Where to roll it, or null to change it.
         */
        opener(spend: HitDiceSpend, pool: DicePool, source: RollDraft['source']) {
            // A spend keeps its place in the list when its roll is accepted.
            const key = `${rest.spends.indexOf(spend)}/${source ?? 'change'}`;
            return {
                ref: (view: ViewInstance | null) => {
                    buttons.current[key] = view;
                },
                onPress: () => {
                    // What's in Rest has been seen by now, and the roll will cover it.
                    rest.acknowledge();
                    openedBy.current = key;
                    setDraft(startRoll(spend, pool, source));
                },
            };
        },
    };
}
