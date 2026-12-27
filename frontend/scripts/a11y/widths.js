/** One window width for each layout in `useBreakpoint()`, in points. */
const WIDTHS = [390, 820, 1180, 1440];

/**
 * The narrowest window for each wide layout, where its columns are tightest, in points. These match
 * `breakpoints` in `src/theme/index.ts`.
 */
const NARROWEST = { tablet: 720, tabletLandscape: 1024, desktop: 1280 };
const NARROWEST_WIDTHS = Object.values(NARROWEST);

/** Each layout at its usual width, and each wide one at its narrowest too. Narrowest first. */
const ALL_WIDTHS = [...WIDTHS, ...NARROWEST_WIDTHS].sort((first, second) => first - second);

module.exports = { WIDTHS, NARROWEST, NARROWEST_WIDTHS, ALL_WIDTHS };
