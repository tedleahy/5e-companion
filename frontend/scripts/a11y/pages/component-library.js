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
            'OverrideBadge',
        ],
        shows: 'SecondaryButton',
    },
    {
        name: 'component library plate parts',
        sections: ['ArmorRing', 'VitalsCutout', 'RailTile', 'Mark', 'SheetTabs', 'SheetStrip'],
        shows: 'SheetStrip',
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
            'NumberTiles',
            'ItemRow',
            'LabeledValues',
            'WarningStrip',
        ],
        shows: 'WarningStrip',
    },
];

module.exports = BATCHES.map(({ name, sections, shows }) => ({
    name,
    route: `/component-library?section=${sections.join(',')}`,
    shows,
    reuseAcrossWidths: true,
}));
