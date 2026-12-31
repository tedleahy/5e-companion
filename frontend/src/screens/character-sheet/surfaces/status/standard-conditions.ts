import type { StandardCondition } from '@/api/character-sheet';

import conditions from '../../../../../../contracts/character-sheet/catalog/conditions.json';

/** The rules' 14 conditions, in display order. */
export const STANDARD_CONDITIONS = conditions as StandardCondition[];

/** Which of them end a spell, as they read before `would end it`: `Incapacitated, … or Unconscious`. */
export const CONCENTRATION_ENDERS = STANDARD_CONDITIONS.filter((one) => one.ends_concentration)
    .map(({ name }) => name)
    .join(', ')
    .replace(/, (?!.*, )/, ' or ');
