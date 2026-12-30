import { createContext } from 'react';

/**
 * Scrolls the section that a component is in by a distance in points, whichever scroller moves it in
 * this layout. For when something new above what the player is using would push that away.
 */
export const SectionMoverContext = createContext<(distance: number) => void>(() => {});
