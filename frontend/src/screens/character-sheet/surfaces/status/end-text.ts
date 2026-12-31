import type { ConditionEffect } from '@/api/character-sheet';

/** When an effect ends, in the rest preview's words, as they read in the middle of a sentence. */
export function endText({ kind, rounds }: ConditionEffect['ends']): string {
    switch (kind) {
        case 'rounds':
            return `${rounds} ${rounds === 1 ? 'round' : 'rounds'} left`;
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
