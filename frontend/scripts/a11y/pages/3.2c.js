const { ALL_WIDTHS, NARROWEST } = require('../widths');

const WIDE_WIDTHS = ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet);

// `BottomSheet` and `SidePanel` include bounded overflowing specimens and interactive dialogs, so
// each case pins the viewport and checks the visible section or live dialog.
module.exports = [
    {
        name: 'bottom sheet library',
        route: '/component-library?section=BottomSheet',
        shows: 'Open short sheet',
        widths: [360, 390],
        pinned: {
            height: 1900,
            selector: '[data-testid="bottom-sheet-demos"]',
            waitFor: '[data-testid="bottom-sheet-body"]',
        },
        fits: true,
        reuseAcrossWidths: true,
    },
    {
        name: 'bottom sheet modal short',
        route: '/component-library?section=BottomSheet',
        shows: 'Open short sheet',
        widths: [360, 390],
        click: {
            selector: '[data-testid="bottom-sheet-demos"] [role="button"]',
            waitFor: '[role="dialog"][aria-modal="true"]',
            shows: 'Brenna is at 0 hit points.',
        },
        pinned: {
            height: 812,
            selector: '[role="dialog"][aria-modal="true"]',
            waitFor: '[data-testid="bottom-sheet-body"]',
        },
        fits: true,
    },
    {
        name: 'side panel on phone',
        route: '/component-library?section=SidePanel',
        shows: "Phones don't use this panel.",
        widths: [360, 390],
        fits: true,
        reuseAcrossWidths: true,
    },
    {
        name: 'side panel library',
        route: '/component-library?section=SidePanel',
        shows: 'Open short panel',
        widths: WIDE_WIDTHS,
        pinned: {
            height: 2250,
            selector: '[data-testid="side-panel-demos"]',
            waitFor: '[data-testid="side-panel-header"]',
        },
        fits: true,
        reuseAcrossWidths: true,
    },
    {
        name: 'side panel live dialog',
        route: '/component-library?section=SidePanel',
        shows: 'Open short panel',
        widths: WIDE_WIDTHS,
        click: {
            selector: '[data-testid="open-short-panel"]',
            waitFor: '[role="dialog"]',
            shows: 'Brenna is at 0 hit points.',
        },
        scroll: {
            selector: '[data-testid="component-library-scroll"]',
            y: 1550,
            waitFor: '[role="dialog"]',
        },
        pinned: {
            height: 900,
            selector: '[role="dialog"]',
            waitFor: '[data-testid="side-panel-header"]',
        },
        fits: true,
    },
    {
        name: 'side panel compact short window',
        route: '/component-library?section=SidePanel',
        shows: 'Open panel with footer',
        widths: [NARROWEST.tablet, 844],
        click: {
            selector: '[data-testid="open-footer-panel"]',
            waitFor: '[role="dialog"]',
            shows: 'Take a short rest',
        },
        scroll: {
            selector: '[data-testid="component-library-scroll"]',
            y: 1620,
            waitFor: '[role="dialog"] [data-testid="side-panel-footer"]',
        },
        pinned: {
            height: 390,
            selector: '[role="dialog"]',
            waitFor: '[data-testid="side-panel-footer"]',
        },
        fits: true,
    },
];
