import type { ComponentType } from 'react';

import type { CharacterSheet } from '@/api/character-sheet';
import type { SheetTab } from '@/components/sheet-tabs';

import { CharacterTab } from './character';
import { GearTab } from './gear';
import { PlayTab } from './play';
import { SpellsTab } from './spells';
import { StatsTab } from './stats';

/** What each section of a sheet shows, as a tab or in a column of its own. */
export const SECTION_CONTENT: Record<SheetTab, ComponentType<{ sheet: CharacterSheet }>> = {
    play: PlayTab,
    stats: StatsTab,
    spells: SpellsTab,
    gear: GearTab,
    character: CharacterTab,
};
