const { ALL_WIDTHS, NARROWEST } = require('../widths');

/** The example sheet with one of its stand-in pads open, checking only the pad. */
const openPad = (container, control, page) => ({
    name: `${container} on the sheet`,
    route: '/component-library?section=SheetSurface:live',
    shows: 'Brenna Duskhollow',
    click: { selector: `[data-plate-control="${control}"]`, waitFor: page.pinned.waitFor },
    fits: true,
    ...page,
});

module.exports = [
    {
        name: 'sheet surface library',
        route: '/component-library?section=SheetSurface',
        shows: 'Open the example sheet',
        fits: true,
        reuseAcrossWidths: true,
    },
    openPad('bottom sheet', 'hit-points', {
        widths: [360, 390],
        pinned: {
            height: 812,
            selector: 'dialog',
            waitFor: '[data-testid="bottom-sheet-body"]',
        },
    }),
    openPad('push', 'rest', {
        widths: [360, 390],
        pinned: {
            height: 812,
            selector: 'dialog',
            waitFor: '[data-testid="pushed-screen"] [aria-label="Back"]',
        },
    }),
    openPad('side panel', 'rest', {
        // The widest is where the panel reaches further than its contents.
        widths: [...ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet), 1920],
        pinned: {
            height: 900,
            selector: '[role="dialog"]',
            waitFor: '[data-testid="surface-footer"]',
        },
    }),
];
