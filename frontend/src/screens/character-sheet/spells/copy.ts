import type { ResetOn } from '@/api/character-sheet';

const REST_LABELS: Record<ResetOn, string> = {
    short_rest: 'Short rest',
    long_rest: 'Long rest',
    dawn: 'Dawn',
    manual: 'By hand',
};

/** Formats when a spellcasting resource recovers, such as `Long rest` or `Short rest`. */
export function restLabel(resetOn: ResetOn): string {
    return REST_LABELS[resetOn];
}
