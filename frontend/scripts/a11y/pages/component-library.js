const { ALL_WIDTHS } = require('../widths');

// Split the library into balanced batches so no single towering page dominates `check:a11y`.
// `WideSheetPlate` is already checked at every width in `2.2.js`.
const BATCHES = [
    {
        name: 'component library basics',
        sections: [
            'Paper',
            'Heading',
            'VisuallyHidden',
            'SearchIcon',
            'ClearIcon',
            'WarningIcon',
            'CharacterToken',
            'HitPoints',
            'LevelBlock',
            'Spinner',
            'PrintPressable',
            'PrimaryButton',
            'SecondaryButton',
            'DangerButton',
            'OverrideBadge',
        ],
        shows: 'SecondaryButton',
    },
    {
        name: 'component library plate parts',
        sections: ['ArmorRing', 'VitalsCutout', 'RailTile', 'Mark', 'SheetTabs'],
        shows: 'SheetTabs',
    },
    {
        name: 'component library strip',
        sections: ['SheetStrip'],
        shows: 'SheetStrip',
        widths: ALL_WIDTHS,
    },
    {
        name: 'component library sheet plate',
        sections: ['SheetPlate'],
        shows: 'Nyra Ashfall',
    },
    {
        name: 'component library compact plate',
        sections: ['CompactSheetPlate'],
        shows: 'Nyra',
    },
    {
        name: 'component library play blocks',
        sections: ['Block', 'PipRow', 'ResourceRow', 'AttackTable', 'ActionRow'],
        shows: 'ActionRow',
    },
    {
        name: 'component library detail blocks',
        sections: [
            'RankShape',
            'SkillRows',
            'CoinTiles',
            'PadSwitch',
            'AmountPad',
            'StepButton',
            'NumberTiles',
            'ItemRow',
            'LabeledValues',
            'WarningStrip',
        ],
        shows: 'WarningStrip',
    },
];

module.exports = BATCHES.map(({ name, sections, shows, widths }) => ({
    name,
    route: `/component-library?section=${sections.join(',')}`,
    shows,
    widths,
    reuseAcrossWidths: true,
}));
