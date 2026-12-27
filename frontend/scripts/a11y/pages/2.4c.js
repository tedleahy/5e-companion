// The library draws the compact row in a window of any height. On the sheet it needs one under 480
// points tall, and the runner grows the window to fit each page.
module.exports = [
    {
        name: 'wide sheet plates at their narrowest',
        route: '/component-library?section=WideSheetPlate',
        shows: 'WideSheetPlate',
        widths: [720, 1024, 1280],
        reuseAcrossWidths: true,
    },
];
