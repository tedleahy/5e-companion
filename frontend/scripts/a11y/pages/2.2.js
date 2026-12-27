const { ALL_WIDTHS } = require('../widths');

// The library's demos put the wide plate at the window's real width, which the page's margins don't.
module.exports = [
    {
        name: 'wide sheet plates',
        route: '/component-library?section=WideSheetPlate',
        shows: 'WideSheetPlate',
        widths: ALL_WIDTHS,
        reuseAcrossWidths: true,
    },
];
