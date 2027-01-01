import type { ComponentType } from 'react';

import type { CharacterSheet } from '@/api/character-sheet';
import type { SurfaceName } from '@/components/sheet-containers/surface-context';

import { HitPointPad } from './hit-points-pad';
import { MoneyPad } from './money-pad';
import { RestPad } from './rest';
import { StatusPad } from './status';

export type SurfaceProps = {
    sheet: CharacterSheet;
    /** Which control opened it, when several do, as given to `useOpener`. */
    control?: string;
    /** Pass it to `SheetSurface`. */
    onClose: () => void;
};

/** What each surface shows: a component that renders one `SheetSurface`. */
export type SurfaceContent = Partial<Record<SurfaceName, ComponentType<SurfaceProps>>>;

/** The player's surfaces. A control whose surface isn't here does nothing. */
export const SHEET_SURFACES: SurfaceContent = {
    'hit-points': HitPointPad,
    money: MoneyPad,
    rest: RestPad,
    status: StatusPad,
};
