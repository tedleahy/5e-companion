const { ALL_WIDTHS, NARROWEST } = require('../widths');

const WIDE_WIDTHS = ALL_WIDTHS.filter((width) => width >= NARROWEST.tablet);

/** What each example shows once it's open. */
const EXAMPLES = {
    short: 'Brenna is at 0 hit points.',
    overflow: 'Blinded',
    footer: 'Take a short rest',
};

/** One example open over the whole window, checking only the sheet or panel. */
const openExample = (section, kind, page) => ({
    name: `${section} ${kind}`,
    route: `/component-library?section=${section}:${kind}`,
    shows: EXAMPLES[kind],
    fits: true,
    ...page,
});

const kinds = Object.keys(EXAMPLES);

module.exports = [
    {
        name: 'bottom sheet library',
        route: '/component-library?section=BottomSheet',
        shows: 'Open short sheet',
        widths: [360, 390],
        fits: true,
        reuseAcrossWidths: true,
    },
    ...kinds.map((kind) =>
        openExample('BottomSheet', kind, {
            widths: [360, 390],
            pinned: {
                height: 812,
                selector: 'dialog',
                waitFor: '[data-testid="bottom-sheet-body"]',
            },
        }),
    ),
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
        fits: true,
        reuseAcrossWidths: true,
    },
    ...kinds.map((kind) =>
        openExample('SidePanel', kind, {
            widths: WIDE_WIDTHS,
            pinned: {
                height: 900,
                selector: '[role="dialog"]',
                waitFor: '[data-testid="side-panel-header"]',
            },
        }),
    ),
    {
        ...openExample('SidePanel', 'footer', {
            widths: [NARROWEST.tablet, 844],
            pinned: {
                height: 390,
                selector: '[role="dialog"]',
                waitFor: '[data-testid="side-panel-footer"]',
            },
        }),
        name: 'SidePanel compact short window',
    },
];
