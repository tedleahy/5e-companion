import { useRef, useState, type ReactNode } from 'react';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Attack, CharacterSheet, Item, ResetOn } from '@/api/character-sheet';
import {
    ACTION_TYPE_LABELS,
    castingTiles,
    firstName,
    formatSigned,
    hitPoints,
    passiveTiles,
    resourceSummary,
    savingThrowRows,
} from '@/characters/display';
import { BottomSheet, BottomSheetSurface } from '@/components/bottom-sheet';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { CharacterToken } from '@/components/character-token';
import { ClearIcon } from '@/components/clear-icon';
import { focusRings } from '@/components/focus-ring';
import { Heading } from '@/components/heading';
import { HitPoints } from '@/components/hit-points';
import { LevelBlock } from '@/components/level-block';
import { Mark, MarkButton } from '@/components/marks';
import { OverrideBadge } from '@/components/override-badge';
import { Paper } from '@/components/paper';
import { PrintPressable } from '@/components/print-pressable';
import { SearchIcon } from '@/components/search-icon';
import { ActionRow } from '@/components/sheet-blocks/action-row';
import { AttackTable } from '@/components/sheet-blocks/attack-table';
import { Block, GroupLabel } from '@/components/sheet-blocks/block';
import { CoinTiles } from '@/components/sheet-blocks/coin-tiles';
import { ItemRow } from '@/components/sheet-blocks/item-row';
import { LabeledValues } from '@/components/sheet-blocks/labeled-values';
import { NumberTiles } from '@/components/sheet-blocks/number-tiles';
import { PipRow } from '@/components/sheet-blocks/pip-row';
import { RankShape } from '@/components/sheet-blocks/rank-shape';
import { ResourceRow } from '@/components/sheet-blocks/resource-row';
import { SkillRows } from '@/components/sheet-blocks/skill-rows';
import { ArmorRing } from '@/components/sheet-plate/armor-ring';
import { CompactSheetPlate } from '@/components/sheet-plate/compact-sheet-plate';
import { ConditionButton } from '@/components/sheet-plate/condition-button';
import { RailTile } from '@/components/sheet-plate/rail-tile';
import { SheetPlate } from '@/components/sheet-plate/sheet-plate';
import { VitalsCutout } from '@/components/sheet-plate/vitals-cutout';
import { WideSheetPlate } from '@/components/sheet-plate/wide-sheet-plate';
import {
    hasSpellAccess,
    selectedSheetTab,
    SheetTabs,
    type SheetTab,
} from '@/components/sheet-tabs';
import {
    coveredAreaProps,
    coveredContentStyle,
    SidePanel,
    SidePanelSurface,
} from '@/components/side-panel';
import { Spinner } from '@/components/spinner';
import { VisuallyHidden } from '@/components/visually-hidden';
import { WarningIcon } from '@/components/warning-icon';
import { WarningStrip } from '@/components/warning-strip';
import { useBreakpoint, type Breakpoint } from '@/hooks/use-breakpoint';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { colors, offsetShadow, typography } from '@/theme';

type DemoSheets = {
    brenna: CharacterSheet;
    thorn: CharacterSheet;
    alarra: CharacterSheet;
    alarraInspired: CharacterSheet;
    vesperAfflicted: CharacterSheet;
    kethraSparse: CharacterSheet;
    nyraUnset: CharacterSheet;
};

/**
 * Loads the golden sheet fixtures only in development so a production release build without
 * `EXPO_PUBLIC_FIXTURES` drops the fixture JSON payloads along with this branch.
 */
function loadDemoSheets(): DemoSheets | null {
    if (__DEV__) {
        // Inside the __DEV__ branch (not after an early return) so Metro's dead-code elimination
        // removes the require() before dependency collection in release builds.
        const { loadSheetFixture } =
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('@/test-utils/sheet-fixtures') as typeof import('@/test-utils/sheet-fixtures');
        const { activeCondition } =
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('@/test-utils/active-condition') as typeof import('@/test-utils/active-condition');
        const brenna = loadSheetFixture('brenna');
        const thorn = loadSheetFixture('thorn');
        const alarra = loadSheetFixture('alarra');
        const alarraInspired: CharacterSheet = {
            ...loadSheetFixture('alarra'),
            inspiration: true,
        };
        const vesperAfflicted: CharacterSheet = {
            ...loadSheetFixture('vesper'),
            conditions: [activeCondition('poisoned', 'Poisoned')],
            exhaustion_level: 2,
        };
        // Frame 62 keeps the AC override and lacks a catalog race for speed.
        const kethraSparse: CharacterSheet = {
            ...loadSheetFixture('thorn'),
            id: 'kethra-sparse',
            name: 'Kethra Ironsong',
            token_ink: colors.overprint,
            ancestry: { race_name: 'Dwarf', subrace_name: 'Hill dwarf' },
            classes: [{ id: '1', name: 'Paladin', level: 3, subclass_name: 'Oath of devotion' }],
            total_level: 3,
            proficiency_bonus: 2,
            hit_points: { current: 28, maximum: 28, temporary: 0 },
            armor_class: { value: 18, calculated: 11, override: 18 },
            initiative: { value: 1, calculated: 1, override: null },
            speed: { value: null, calculated: null, override: null },
            spellcasting: [],
            concentration: null,
            inspiration: false,
            conditions: [],
            exhaustion_level: 0,
        };
        const nyraUnset: CharacterSheet = {
            ...loadSheetFixture('thorn'),
            id: 'sparse',
            name: 'Nyra Ashfall',
            token_ink: colors.overprint,
            ancestry: { race_name: 'Elf', subrace_name: null },
            classes: [],
            total_level: 0,
            proficiency_bonus: 2,
            hit_points: { current: null, maximum: null, temporary: 0 },
            armor_class: { value: null, calculated: null, override: null },
            initiative: { value: null, calculated: null, override: null },
            speed: { value: null, calculated: null, override: null },
            spellcasting: [],
            concentration: null,
            inspiration: false,
            conditions: [],
            exhaustion_level: 0,
        };

        return {
            brenna,
            thorn,
            alarra,
            alarraInspired,
            vesperAfflicted,
            kethraSparse,
            nyraUnset,
        };
    }

    return null;
}

const DEMO_SHEETS = loadDemoSheets();

/** One for each way uses come back. Frame 62's Lay on hands is too big for pips. */
const NO_SUMMARY_RESOURCES: { name: string; reset_on: ResetOn; uses: number }[] = [
    { name: 'Lay on hands', reset_on: 'long_rest', uses: 15 },
    { name: 'Channel divinity', reset_on: 'short_rest', uses: 1 },
    { name: 'Wand charges', reset_on: 'dawn', uses: 7 },
    { name: 'Lucky coin', reset_on: 'manual', uses: 1 },
];

/** One component on the page: where it lives, what it's for, and its variants rendered live. */
type Entry = {
    name: string;
    path: string;
    description?: string;
    /** Draws the demo under the card at the window's full width, for a layout wider than the card. */
    fullWidth?: boolean;
    /** A function so that it can use `styles`, which is defined below the list. */
    demo: () => ReactNode;
};

const ENTRIES: Entry[] = [
    {
        name: 'Paper',
        path: 'src/components/paper.tsx',
        description:
            'The page background, with a dot grid and a coarser line grid. This page sits on one too.',
        demo: () => (
            <View style={styles.paperFrame}>
                <Paper style={styles.paperDemo}>
                    <Text style={[typography.subtitle, styles.body]}>
                        Children render above the grid.
                    </Text>
                </Paper>
            </View>
        ),
    },
    {
        name: 'Heading',
        path: 'src/components/heading.tsx',
        description:
            'Text that screen readers treat as a heading, at level 1, 2 or 3. It sets no style of its own. On the web the level picks h1 to h3.',
        demo: () => (
            <Heading level={3} style={[typography.namePhone, styles.body]}>
                A level 3 heading
            </Heading>
        ),
    },
    {
        name: 'VisuallyHidden',
        path: 'src/components/visually-hidden.tsx',
        description:
            'Text that screen readers read but nobody sees. A screen reader reads a hidden line after the sentence below.',
        demo: () => (
            <View>
                <Text style={[typography.subtitle, styles.body]}>
                    Nothing visible follows this.
                </Text>
                <VisuallyHidden>
                    <Text>This line is only for screen readers.</Text>
                </VisuallyHidden>
            </View>
        ),
    },
    {
        name: 'SearchIcon',
        path: 'src/components/search-icon.tsx',
        description: 'The magnifying glass in the search field, in any ink.',
        demo: () => (
            <Row>
                <Variant label="Dim">
                    <SearchIcon color={colors.dim} />
                </Variant>
                <Variant label="Structural">
                    <SearchIcon color={colors.structural} />
                </Variant>
            </Row>
        ),
    },
    {
        name: 'ClearIcon',
        path: 'src/components/clear-icon.tsx',
        description: "The × on the search field's clear button, in any ink.",
        demo: () => (
            <Row>
                <Variant label="Structural">
                    <ClearIcon color={colors.structural} />
                </Variant>
            </Row>
        ),
    },
    {
        name: 'WarningIcon',
        path: 'src/components/warning-icon.tsx',
        description: 'The outlined warning triangle used by notices, in the supplied ink.',
        demo: () => (
            <Row>
                <Variant label="18, accent text">
                    <WarningIcon size={18} color={colors.accentText} />
                </Variant>
                <Variant label="20, accent text">
                    <WarningIcon size={20} color={colors.accentText} />
                </Variant>
                <Variant label="20, structural">
                    <WarningIcon size={20} color={colors.structural} />
                </Variant>
            </Row>
        ),
    },
    {
        name: 'CharacterToken',
        path: 'src/components/character-token.tsx',
        description:
            "A round token with the first letter of a character's name, optional ink fill, level badge, and plate ring.",
        demo: () => (
            <View style={styles.stack}>
                <Row>
                    <Variant label="56">
                        <CharacterToken name="Thorn Grimsby" />
                    </Variant>
                    <Variant label="64">
                        <CharacterToken name="Ásta Varr" size={64} />
                    </Variant>
                    <Variant label="Draft">
                        <CharacterToken name="Nyra Ashfall" draft />
                    </Variant>
                    <Variant label="Unnamed draft">
                        <CharacterToken name={null} draft />
                    </Variant>
                    <Variant label="Draft, 64">
                        <CharacterToken name="Kethra Ironsong" draft size={64} />
                    </Variant>
                </Row>
                <View style={styles.plate}>
                    <Text style={[typography.smallLabel, styles.onPlate]}>On the sheet plate</Text>
                    <Row>
                        <Variant label="Structural, level 6" onPlate>
                            <CharacterToken
                                name="Brenna Duskhollow"
                                ink={colors.structural}
                                level={6}
                                onPlate
                            />
                        </Variant>
                        <Variant label="Accent, level 8" onPlate>
                            <CharacterToken
                                name="Thorn Grimsby"
                                ink={colors.accent}
                                level={8}
                                onPlate
                            />
                        </Variant>
                        <Variant label="Overprint, level 7" onPlate>
                            <CharacterToken
                                name="Vesper Quill"
                                ink={colors.overprint}
                                level={7}
                                onPlate
                            />
                        </Variant>
                        <Variant label="Level 0 (no badge)" onPlate>
                            <CharacterToken
                                name="Nyra Ashfall"
                                ink={colors.overprint}
                                level={0}
                                onPlate
                            />
                        </Variant>
                    </Row>
                </View>
            </View>
        ),
    },
    {
        name: 'HitPoints',
        path: 'src/components/hit-points.tsx',
        description: 'The ten-segment meter and the line under it, from hitPoints().',
        demo: () => (
            <View style={styles.stack}>
                <Variant label="Healthy" wide>
                    <HitPoints display={hitPoints({ current: 68, maximum: 72, temporary: 0 })} />
                </Variant>
                <Variant label="Hurt, with temporary" wide>
                    <HitPoints display={hitPoints({ current: 30, maximum: 64, temporary: 5 })} />
                </Variant>
                <Variant label="At zero" wide>
                    <HitPoints display={hitPoints({ current: 0, maximum: 40, temporary: 0 })} />
                </Variant>
                <Variant label="Not set" wide>
                    <HitPoints
                        display={hitPoints({ current: null, maximum: null, temporary: 0 })}
                    />
                </Variant>
            </View>
        ),
    },
    {
        name: 'LevelBlock',
        path: 'src/components/level-block.tsx',
        description: 'Total level under a small label, or a dim dash with no classes.',
        demo: () => (
            <Row>
                <Variant label="Set">
                    <LevelBlock level={8} />
                </Variant>
                <Variant label="No classes">
                    <LevelBlock level={0} />
                </Variant>
                <Variant label="Large">
                    <LevelBlock level={12} large />
                </Variant>
            </Row>
        ),
    },
    {
        name: 'Spinner',
        path: 'src/components/spinner.tsx',
        description: 'Turns once every 0.9 seconds, and holds still when reduced motion is on.',
        demo: () => (
            <Row>
                <Variant label="16">
                    <Spinner size={16} />
                </Variant>
                <Variant label="36">
                    <Spinner size={36} />
                </Variant>
                <Variant label="44">
                    <Spinner size={44} />
                </Variant>
            </Row>
        ),
    },
    {
        name: 'PrintPressable',
        path: 'src/components/print-pressable.tsx',
        description:
            'A printed surface that sinks onto its shadow while pressed. Press one to see it move.',
        demo: () => (
            <Row>
                {([3, 4, 5] as const).map((depth) => (
                    <Variant key={depth} label={`Depth ${depth}`}>
                        <PrintPressable
                            depth={depth}
                            role="button"
                            aria-label={`Press me, depth ${depth}`}
                            style={styles.pressableDemo}
                        >
                            <Text style={[typography.buttonSecondary, styles.structural]}>
                                Press me
                            </Text>
                        </PrintPressable>
                    </Variant>
                ))}
                <Variant label="Structural shadow">
                    <PrintPressable
                        depth={5}
                        shadowToken="structural"
                        role="button"
                        aria-label="Press me, structural shadow"
                        style={styles.pressableDemo}
                    >
                        <Text style={[typography.buttonSecondary, styles.structural]}>
                            Press me
                        </Text>
                    </PrintPressable>
                </Variant>
            </Row>
        ),
    },
    {
        name: 'PrimaryButton',
        path: 'src/components/buttons.tsx',
        description: 'The main action on a screen: accent fill with a structural shadow.',
        demo: () => (
            <View style={styles.stack}>
                <Variant label="Large" wide>
                    <PrimaryButton label="Create character" />
                </Variant>
                <Variant label="Medium">
                    <PrimaryButton label="Create character" size="medium" />
                </Variant>
            </View>
        ),
    },
    {
        name: 'SecondaryButton',
        path: 'src/components/buttons.tsx',
        description: 'Outlined, for every other action.',
        demo: () => (
            <View style={styles.stack}>
                <Row>
                    <Variant label="Large">
                        <SecondaryButton label="Sort: level" size="large" />
                    </Variant>
                    <Variant label="Medium, as a link">
                        <SecondaryButton
                            label="Open sheet"
                            aria-label="Open sheet for Thorn Grimsby, Mountain dwarf fighter, Champion"
                            role="link"
                            size="medium"
                        />
                    </Variant>
                    <Variant label="Small">
                        <SecondaryButton label="Resume" size="small" />
                    </Variant>
                </Row>
                <View style={styles.plate}>
                    <Text style={[typography.smallLabel, styles.onPlate]}>On the plate</Text>
                    <SecondaryButton
                        label="Sort: name"
                        size="large"
                        onPlate
                        style={styles.plateButton}
                    />
                </View>
            </View>
        ),
    },
    {
        name: 'OverrideBadge',
        path: 'src/components/override-badge.tsx',
        description: 'Marks a derived number the player has replaced with their own value.',
        demo: () => (
            <Row>
                <Variant label="Inline">
                    <OverrideBadge />
                </Variant>
                <Variant label="Pinned to corner">
                    <View style={styles.badgeHost}>
                        <Text style={[typography.buttonSecondary, styles.structural]}>19</Text>
                        <OverrideBadge pinned />
                    </View>
                </Variant>
            </Row>
        ),
    },
    {
        name: 'ArmorRing',
        path: 'src/components/sheet-plate/armor-ring.tsx',
        description: 'The round armor class button on the tall and compact sheet plates.',
        demo: () => (
            <View style={styles.plate}>
                <Row>
                    <Variant label="Default" onPlate>
                        <ArmorRing value={13} />
                    </Variant>
                    <Variant label="Overridden" onPlate>
                        <ArmorRing value={19} overridden />
                    </Variant>
                    <Variant label="Not set" onPlate>
                        <ArmorRing value={null} />
                    </Variant>
                    <Variant label="Compact" onPlate>
                        <ArmorRing value={13} size="compact" />
                    </Variant>
                    <Variant label="Compact, overridden" onPlate>
                        <ArmorRing value={19} size="compact" overridden />
                    </Variant>
                    <Variant label="Compact, not set" onPlate>
                        <ArmorRing value={null} size="compact" />
                    </Variant>
                </Row>
            </View>
        ),
    },
    {
        name: 'VitalsCutout',
        path: 'src/components/sheet-plate/vitals-cutout.tsx',
        description: 'The card cutout on the tall plate holding the meter and hit point line.',
        demo: () => (
            <View style={[styles.plate, styles.plateFrame]}>
                <Variant label="Healthy" wide onPlate>
                    <VitalsCutout hitPoints={{ current: 68, maximum: 72, temporary: 0 }} />
                </Variant>
                <Variant label="With temporary" wide onPlate>
                    <VitalsCutout hitPoints={{ current: 31, maximum: 44, temporary: 5 }} />
                </Variant>
                <Variant label="Hurt" wide onPlate>
                    <VitalsCutout hitPoints={{ current: 12, maximum: 26, temporary: 0 }} />
                </Variant>
                <Variant label="Not set" wide onPlate>
                    <VitalsCutout hitPoints={{ current: null, maximum: null, temporary: 0 }} />
                </Variant>
            </View>
        ),
    },
    {
        name: 'RailTile',
        path: 'src/components/sheet-plate/rail-tile.tsx',
        description: 'A stat rail cutout on the tall plate for Initiative, Speed, and Spell save.',
        demo: () => (
            <View style={[styles.plate, styles.plateFrame]}>
                <Variant label="Calculated, overridden, and unset" wide onPlate>
                    <View style={styles.railDemo}>
                        <RailTile label="Initiative" value="+2" />
                        <RailTile label="Speed" value="30" overridden />
                        <RailTile label="Spell save" value={null} />
                    </View>
                </Variant>
                <Variant label="Proficiency and zero modifier" wide onPlate>
                    <View style={styles.railDemo}>
                        <RailTile label="Proficiency" value="+3" />
                        <RailTile label="Initiative" value="+0" />
                    </View>
                </Variant>
            </View>
        ),
    },
    {
        name: 'Mark',
        path: 'src/components/marks.tsx',
        description: 'Outlined status labels, interactive plate marks, and the Condition button.',
        demo: () => (
            <View style={styles.stack}>
                <Row>
                    <Variant label="Ok">
                        <Mark label="2 paths" tone="ok" />
                    </Variant>
                    <Variant label="Bad">
                        <Mark label="Poisoned" tone="bad" />
                    </Variant>
                    <Variant label="Conc">
                        <Mark label="Active" tone="conc" />
                    </Variant>
                </Row>
                <View style={styles.plate}>
                    <Text style={[typography.smallLabel, styles.onPlate]}>
                        Interactive on the plate
                    </Text>
                    <Row>
                        <MarkButton
                            label="Poisoned"
                            tone="bad"
                            aria-label="Poisoned, open status"
                            opensDialog
                        />
                        <MarkButton
                            label="Concentrating: Hex"
                            tone="conc"
                            aria-label="Concentrating: Hex, open Hex"
                        />
                        <MarkButton
                            label="Inspired"
                            tone="ok"
                            aria-label="Inspired, open status"
                            opensDialog
                        />
                        <ConditionButton />
                    </Row>
                </View>
            </View>
        ),
    },
    {
        name: 'SheetTabs',
        path: 'src/components/sheet-tabs.tsx',
        description:
            'The attached tab bar under the sheet plate on a phone. Tap a tab or use arrow keys on web.',
        demo: () => (
            <View style={styles.stack}>
                <PlateStory label="Five tabs (spellcaster)">
                    <InteractiveSheetTabs includeSpells />
                </PlateStory>
                <PlateStory label="Four tabs (no spellcasting)">
                    <InteractiveSheetTabs includeSpells={false} />
                </PlateStory>
            </View>
        ),
    },
    {
        name: 'SheetStrip',
        path: 'src/components/sheet-tabs.tsx',
        description:
            'SheetTabs from 720 wide: a heading above each column that never changes, then the tabs for the last one.',
        fullWidth: true,
        demo: () => <StripStories />,
    },
    {
        name: 'SheetPlate',
        path: 'src/components/sheet-plate/sheet-plate.tsx',
        description: 'The tall character sheet header in its full set of character states.',
        demo: () =>
            DEMO_SHEETS ? (
                <View style={styles.stack}>
                    <PlateStory label="Brenna Duskhollow (with attached tabs)">
                        <AttachedPlateDemo sheet={DEMO_SHEETS.brenna} includeSpells />
                    </PlateStory>
                    <PlateStory label="Thorn Grimsby (no spellcasting, four tabs)">
                        <AttachedPlateDemo sheet={DEMO_SHEETS.thorn} includeSpells={false} />
                    </PlateStory>
                    <PlateStory label="Alarra Vane (overridden armor class, standalone)">
                        <SheetPlate sheet={DEMO_SHEETS.alarra} headingLevel={3} attached={false} />
                    </PlateStory>
                    <PlateStory label="Vesper Quill (multiclass, hurt, conditions and exhaustion)">
                        <SheetPlate
                            sheet={DEMO_SHEETS.vesperAfflicted}
                            headingLevel={3}
                            attached={false}
                        />
                    </PlateStory>
                    <PlateStory label="Kethra Ironsong (saved HP and AC override, unknown speed)">
                        <AttachedPlateDemo sheet={DEMO_SHEETS.kethraSparse} includeSpells={false} />
                    </PlateStory>
                    <PlateStory label="Nyra Ashfall (level 0, unset HP and stats)">
                        <SheetPlate
                            sheet={DEMO_SHEETS.nyraUnset}
                            headingLevel={3}
                            attached={false}
                        />
                    </PlateStory>
                </View>
            ) : null,
    },
    {
        name: 'CompactSheetPlate',
        path: 'src/components/sheet-plate/compact-sheet-plate.tsx',
        description: 'The single-row compact plate with priority status mark collapsing.',
        demo: () =>
            DEMO_SHEETS ? (
                <View style={styles.stack}>
                    <PlateStory label="Brenna (concentration, temporary HP, attached tabs)">
                        <AttachedPlateDemo sheet={DEMO_SHEETS.brenna} includeSpells compact />
                    </PlateStory>
                    <PlateStory label="Vesper (multiple bad marks collapsed to +1)">
                        <CompactSheetPlate
                            sheet={DEMO_SHEETS.vesperAfflicted}
                            headingLevel={3}
                            attached={false}
                        />
                    </PlateStory>
                    <PlateStory label="Alarra (overridden AC, inspired)">
                        <CompactSheetPlate
                            sheet={DEMO_SHEETS.alarraInspired}
                            headingLevel={3}
                            attached={false}
                        />
                    </PlateStory>
                    <PlateStory label="Thorn (no status marks, standalone)">
                        <CompactSheetPlate
                            sheet={DEMO_SHEETS.thorn}
                            headingLevel={3}
                            attached={false}
                        />
                    </PlateStory>
                    <PlateStory label="Kethra (saved HP, overridden AC)">
                        <CompactSheetPlate
                            sheet={DEMO_SHEETS.kethraSparse}
                            headingLevel={3}
                            attached={false}
                        />
                    </PlateStory>
                    <PlateStory label="Nyra (unset HP and AC)">
                        <CompactSheetPlate
                            sheet={DEMO_SHEETS.nyraUnset}
                            headingLevel={3}
                            attached={false}
                        />
                    </PlateStory>
                </View>
            ) : null,
    },
    {
        name: 'WideSheetPlate',
        path: 'src/components/sheet-plate/wide-sheet-plate.tsx',
        description:
            'The sheet header from 720 points wide: two rows on a tablet, one from 1280. Resize the window to see each. A window under 480 tall gets the compact row, drawn last here.',
        fullWidth: true,
        demo: () => DEMO_SHEETS && <WidePlateDemos sheets={DEMO_SHEETS} />,
    },
    {
        name: 'Block',
        path: 'src/components/sheet-blocks/block.tsx',
        description:
            'The card around each group of content on a tab: a heading, an optional note, and rows. GroupLabel starts a cluster of them.',
        demo: () => (
            <View style={styles.blocks}>
                <Block title="Attuned" note="1 of 3" headingLevel={3}>
                    <GroupLabel first>Group label</GroupLabel>
                    <ActionRow name="First row" summary="No rule above it" />
                    <ActionRow name="Second row" summary="Ruled" ruled />
                </Block>
                <Block title="A heading alone" headingLevel={3} />
            </View>
        ),
    },
    {
        name: 'PipRow',
        path: 'src/components/sheet-blocks/pip-row.tsx',
        description:
            'A pip per use, filled for the uses left. Narrower from five up. One control for screen readers and the keyboard.',
        demo: () => (
            <Row>
                {[
                    { current: 1, maximum: 1 },
                    { current: 0, maximum: 2 },
                    { current: 3, maximum: 4 },
                    { current: 3, maximum: 5 },
                    { current: 8, maximum: 8 },
                ].map(({ current, maximum }) => (
                    <Variant key={maximum} label={`${current} of ${maximum}`}>
                        <PipRow
                            label={`Example with ${maximum}`}
                            current={current}
                            maximum={maximum}
                        />
                    </Variant>
                ))}
            </Row>
        ),
    },
    {
        name: 'ResourceRow',
        path: 'src/components/sheet-blocks/resource-row.tsx',
        description:
            'A resource with its pips, or a count between minus and plus for more than eight or an unknown maximum. Unlimited uses show an infinity sign.',
        demo: () => (
            <View style={styles.stack}>
                <SheetBlocks title="No summary" names={['brenna']}>
                    {({ resources: [resource] }) =>
                        NO_SUMMARY_RESOURCES.map(({ name, reset_on, uses }, index) => (
                            <ResourceRow
                                key={name}
                                name={name}
                                summary={resourceSummary({ ...resource, summary: null, reset_on })}
                                current={uses}
                                maximum={uses}
                                ruled={index > 0}
                            />
                        ))
                    }
                </SheetBlocks>
                <View style={styles.blocks}>
                    <Block title="No known maximum" headingLevel={3}>
                        <ResourceRow
                            name="Spell slots"
                            summary="1st level, long rest"
                            current={2}
                            maximum={null}
                        />
                        <ResourceRow
                            name="Rage"
                            summary="At level 20, long rest"
                            current={6}
                            maximum={null}
                            unlimited
                            ruled
                        />
                    </Block>
                </View>
                <SheetBlocks title="Resources" names={['brenna', 'thorn']}>
                    {({ resources }) =>
                        resources.map((resource, index) => (
                            <ResourceRow
                                key={resource.id}
                                name={resource.name}
                                summary={resourceSummary(resource)}
                                current={resource.current}
                                maximum={resource.maximum}
                                unlimited={resource.unlimited}
                                ruled={index > 0}
                            />
                        ))
                    }
                </SheetBlocks>
            </View>
        ),
    },
    {
        name: 'AttackTable',
        path: 'src/components/sheet-blocks/attack-table.tsx',
        description: 'Attacks with their hit and damage in columns. Enlarged text stacks them.',
        demo: () => (
            <View style={styles.stack}>
                <SheetBlocks title="Attacks" names={['brenna', 'thorn', 'alarra']}>
                    {({ attacks }) => <AttackTable attacks={attacks} />}
                </SheetBlocks>
                <SheetBlocks title="Not set, and two rolls" names={['thorn']}>
                    {({ attacks: [warhammer, handaxe] }) => (
                        <AttackTable
                            attacks={[
                                {
                                    ...warhammer,
                                    attack_bonus: null,
                                    damage: [...warhammer.damage, { dice: '1d6', type: 'cold' }],
                                },
                                {
                                    ...handaxe,
                                    attack_bonus: null,
                                    save: { ability: 'wis', dc: null },
                                },
                            ]}
                        />
                    )}
                </SheetBlocks>
            </View>
        ),
    },
    {
        name: 'ActionRow',
        path: 'src/components/sheet-blocks/action-row.tsx',
        description: 'A row that opens the details of an action, spell or feature.',
        demo: () => (
            <SheetBlocks title="Actions" names={['brenna']}>
                {({ actions }) =>
                    actions.map((action, index) => (
                        <View key={action.id}>
                            {action.type !== actions[index - 1]?.type && (
                                <GroupLabel first={index === 0}>
                                    {ACTION_TYPE_LABELS[action.type]}
                                </GroupLabel>
                            )}
                            <ActionRow
                                name={action.name}
                                summary={action.summary}
                                marks={action.marks}
                                ruled={index > 0}
                            />
                        </View>
                    ))
                }
            </SheetBlocks>
        ),
    },
    {
        name: 'RankShape',
        path: 'src/components/sheet-blocks/rank-shape.tsx',
        description: 'Proficiency as a shape, never as color alone.',
        demo: () => (
            <Row>
                <Variant label="None">
                    <RankShape rank={null} />
                </Variant>
                <Variant label="Half">
                    <RankShape rank="half" />
                </Variant>
                <Variant label="Proficient">
                    <RankShape rank="proficient" />
                </Variant>
                <Variant label="Expertise">
                    <RankShape rank="expertise" />
                </Variant>
            </Row>
        ),
    },
    {
        name: 'SkillRows',
        path: 'src/components/sheet-blocks/skill-rows.tsx',
        description:
            'Skills or saving throws in two columns, with the rank, the bonus and a badge on a replaced bonus.',
        demo: () => (
            <View style={styles.stack}>
                <SheetBlocks title="Skills" names={['alarra']}>
                    {({ skills }) => <SkillRows rows={skills} />}
                </SheetBlocks>
                <SheetBlocks title="Half ranks" names={['thorn']}>
                    {({ skills }) => (
                        <SkillRows rows={skills.filter(({ rank }) => rank === 'half')} />
                    )}
                </SheetBlocks>
                <SheetBlocks title="Expertise" names={['vesperAfflicted']}>
                    {({ skills }) => (
                        <SkillRows rows={skills.filter(({ rank }) => rank === 'expertise')} />
                    )}
                </SheetBlocks>
                <SheetBlocks title="Saving throws" names={['brenna']}>
                    {({ saving_throws }) => <SkillRows rows={savingThrowRows(saving_throws)} />}
                </SheetBlocks>
                <SheetBlocks title="Not set" names={['brenna']}>
                    {({ saving_throws }) => (
                        <SkillRows
                            rows={savingThrowRows(saving_throws.slice(0, 2)).map((row) => ({
                                ...row,
                                bonus: { value: null, calculated: null, override: null },
                            }))}
                        />
                    )}
                </SheetBlocks>
            </View>
        ),
    },
    {
        name: 'CoinTiles',
        path: 'src/components/sheet-blocks/coin-tiles.tsx',
        description: 'A tile per coin, zero included. Enlarged text wraps them.',
        demo: () => (
            <SheetBlocks title="Money" names={['brenna']}>
                {({ money }) => <CoinTiles money={money} />}
            </SheetBlocks>
        ),
    },
    {
        name: 'NumberTiles',
        path: 'src/components/sheet-blocks/number-tiles.tsx',
        description:
            'Numbers over their captions, on casting cards, passive scores and detail cards. Enlarged text stacks them.',
        demo: () => (
            <View style={styles.stack}>
                <SheetBlocks title="Casting" names={['brenna']}>
                    {({ spellcasting }) =>
                        spellcasting.map((source, index) => (
                            <View key={source.id}>
                                <GroupLabel first={index === 0}>{source.name}</GroupLabel>
                                <NumberTiles tiles={castingTiles(source)} />
                            </View>
                        ))
                    }
                </SheetBlocks>
                <SheetBlocks title="Passive scores" names={['alarra']}>
                    {({ passives }) => <NumberTiles tiles={passiveTiles(passives)} />}
                </SheetBlocks>
                <SheetBlocks title="Dagger" names={['brenna']}>
                    {({ attacks }) => <NumberTiles tiles={daggerTiles(attacks)} />}
                </SheetBlocks>
                <SheetBlocks title="Not set" names={['brenna']}>
                    {({ spellcasting: [pactMagic] }) => (
                        <NumberTiles
                            tiles={castingTiles({
                                ...pactMagic,
                                ability: null,
                                save_dc: { value: null, calculated: null, override: null },
                                attack_bonus: { value: null, calculated: null, override: null },
                            })}
                        />
                    )}
                </SheetBlocks>
            </View>
        ),
    },
    {
        name: 'ItemRow',
        path: 'src/components/sheet-blocks/item-row.tsx',
        description:
            'An item with its quantity and where it is. A container shows its contents underneath.',
        demo: () => (
            <View style={styles.stack}>
                <SheetBlocks title="Items" names={['brenna']}>
                    {({ items }) => <LooseItems items={items} />}
                </SheetBlocks>
                <SheetBlocks title="Own words, and nested" names={['brenna']}>
                    {({ items }) => <LooseItems items={nestedItems(items)} />}
                </SheetBlocks>
            </View>
        ),
    },
    {
        name: 'LabeledValues',
        path: 'src/components/sheet-blocks/labeled-values.tsx',
        description: 'Short facts as labels with their values beside them.',
        demo: () => (
            <SheetBlocks title="About" names={['brenna']}>
                {({ profile: { age, height, appearance } }) => (
                    <LabeledValues
                        values={[
                            { label: 'Age', value: age ?? '' },
                            { label: 'Height', value: height ?? '' },
                            { label: 'Appearance', value: appearance ?? '' },
                        ]}
                    />
                )}
            </SheetBlocks>
        ),
    },
    {
        name: 'WarningStrip',
        path: 'src/components/warning-strip.tsx',
        description: 'A rules warning in the margin, with a button when there is something to do.',
        demo: () => (
            <Paper style={styles.stripDemo}>
                <WarningStrip
                    lead="Three slots marked spent, two exist."
                    detail="Pact magic went from three slots to two when you rebuilt level 6."
                    action="Fix"
                />
                <WarningStrip
                    lead="Hunger of Hadar is no longer in your sources."
                    detail="The saved spell stays on the sheet. Open it to enter the details by hand."
                    action="Open"
                />
            </Paper>
        ),
    },
    {
        name: 'BottomSheet',
        path: 'src/components/bottom-sheet.tsx',
        description:
            'Static modal sheet for phones. Appears immediately along the bottom edge over a scrim with a pinned title, scrolling body, optional footer and Close.',
        demo: () => <BottomSheetDemos />,
    },
    {
        name: 'SidePanel',
        path: 'src/components/side-panel.tsx',
        description:
            'Non-modal side panel for tablets and desktops. Covers the last column while keeping neighboring columns usable.',
        fullWidth: true,
        demo: () => <SidePanelDemos />,
    },
];

/**
 * The same block for some of the demo characters, so rows show with real data. The accessibility
 * check slows down sharply as this page grows, so name only characters that show something new.
 *
 * @param props.title - What the block holds. Its note is the character's first name.
 * @param props.names - The characters to show a block for.
 * @param props.children - Renders the block's rows for one character.
 */
function SheetBlocks({
    title,
    names,
    children,
}: {
    title: string;
    names: (keyof DemoSheets)[];
    children: (sheet: CharacterSheet) => ReactNode;
}) {
    if (!DEMO_SHEETS) return null;

    return (
        <View style={styles.blocks}>
            {names.map((name) => {
                const sheet = DEMO_SHEETS[name];
                return (
                    <Block key={name} title={title} note={firstName(sheet.name)} headingLevel={3}>
                        {children(sheet)}
                    </Block>
                );
            })}
        </View>
    );
}

function LooseItems({ items }: { items: Item[] }) {
    return items
        .filter(({ container_id }) => container_id === null)
        .map((item, index) => (
            <ItemRow key={item.id} item={item} items={items} ruled={index > 0} />
        ));
}

/** A dagger kept somewhere the app has no label for, and a pouch inside a backpack. */
function nestedItems(items: Item[]): Item[] {
    const find = (name: string) => items.filter((item) => item.name === name);

    return [
        ...find('Dagger').map((dagger) => ({
            ...dagger,
            equipped_slot: 'Strapped across the outside of my left boot',
        })),
        ...find('Backpack').flatMap((backpack) => [
            { ...backpack, summary: '1 thing inside' },
            {
                ...backpack,
                id: 'pouch',
                name: 'Pouch',
                summary: '1 thing inside',
                container_id: backpack.id,
            },
        ]),
        ...find('Tinderbox').map((tinderbox) => ({ ...tinderbox, container_id: 'pouch' })),
    ];
}

/** Frame 17's numbers for a thrown dagger: to hit, damage and range. */
function daggerTiles(attacks: Attack[]) {
    const dagger = attacks.find(({ name }) => name === 'Dagger');
    if (!dagger) return [];
    const [{ dice, type }] = dagger.damage;

    return [
        { label: 'To hit', value: formatSigned(dagger.attack_bonus) },
        { label: `${type[0].toUpperCase()}${type.slice(1)}`, value: dice },
        { label: 'Thrown, ft', value: `${dagger.range?.normal}/${dagger.range?.long}` },
    ];
}

/**
 * Sheet tabs that switch when tapped, as they do under a sheet's header.
 *
 * @param props.includeSpells - Whether to show the Spells tab.
 * @param props.initialTab - The tab asked for at first. Defaults to the layout's own first choice.
 * @param props.layout - The layout to draw. Defaults to the phone's.
 */
function InteractiveSheetTabs({
    includeSpells,
    initialTab,
    layout = 'phone',
}: {
    includeSpells: boolean;
    initialTab?: SheetTab;
    layout?: Breakpoint;
}) {
    const [requested, setRequested] = useState(initialTab);

    return (
        <SheetTabs
            activeTab={selectedSheetTab({ layout, hasSpells: includeSpells, requested })}
            includeSpells={includeSpells}
            layout={layout}
            headingLevel={3}
            onSelect={setRequested}
        />
    );
}

/** The strips for the window's own layout, with the tabs each character has. */
function StripStories() {
    const layout = useBreakpoint();
    if (layout === 'phone') return <WideOnlyNote part="strip" />;
    if (!DEMO_SHEETS) return null;

    const { brenna, thorn } = DEMO_SHEETS;
    return (
        <View style={styles.wideDemos}>
            {[
                { label: 'Strip, Brenna (spellcaster)', sheet: brenna },
                { label: 'Strip, Thorn (no spellcasting)', sheet: thorn },
                {
                    label: 'Strip, Brenna opened from a Stats link',
                    sheet: brenna,
                    initialTab: 'stats' as const,
                },
            ].map(({ label, sheet, initialTab }) => (
                <View key={label} style={styles.plateStory}>
                    <Text style={[typography.smallLabel, styles.label, styles.stripLabel]}>
                        {label}
                    </Text>
                    <InteractiveSheetTabs
                        includeSpells={hasSpellAccess(sheet)}
                        initialTab={initialTab}
                        layout={layout}
                    />
                </View>
            ))}
        </View>
    );
}

/**
 * A header plate with the tab bar attached under it, as at the top of a sheet.
 *
 * @param props.sheet - The character to show.
 * @param props.includeSpells - Whether to show the Spells tab.
 * @param props.compact - Whether to show the compact plate, with Spells selected when it's shown,
 *   rather than the tall one, with Play selected. Defaults to false.
 */
function AttachedPlateDemo({
    sheet,
    includeSpells,
    compact = false,
}: {
    sheet: CharacterSheet;
    includeSpells: boolean;
    compact?: boolean;
}) {
    const Plate = compact ? CompactSheetPlate : SheetPlate;

    return (
        <View>
            <Plate sheet={sheet} headingLevel={3} attached />
            <InteractiveSheetTabs
                includeSpells={includeSpells}
                initialTab={compact && includeSpells ? 'spells' : 'play'}
            />
        </View>
    );
}

/**
 * The wide plate for each character, across the whole window, then the compact row a short window gets.
 *
 * @param props.sheets - The fixture characters to show.
 */
function WidePlateDemos({ sheets }: { sheets: DemoSheets }) {
    if (useBreakpoint() === 'phone') return <WideOnlyNote part="plate" />;

    return (
        <View style={styles.wideDemos}>
            {[false, true].flatMap((compact) =>
                [
                    sheets.brenna,
                    sheets.alarra,
                    sheets.vesperAfflicted,
                    sheets.thorn,
                    sheets.kethraSparse,
                ].map((sheet) => (
                    <WideSheetPlate
                        key={`${sheet.id}-${compact}`}
                        sheet={sheet}
                        headingLevel={3}
                        attached={false}
                        compact={compact}
                    />
                )),
            )}
        </View>
    );
}

/** What a phone shows instead of a demo that only wide windows use. */
function WideOnlyNote({ part }: { part: 'plate' | 'strip' | 'panel' }) {
    return (
        <Text style={[typography.subtitle, styles.label]}>
            {`Phones don't use this ${part}. Open the library in a window at least 720 points wide.`}
        </Text>
    );
}

/** Sample condition rows used by the BottomSheet and SidePanel demos (15 rows overflow at 390×812). */
const OVERFLOW_ITEMS = [
    { label: 'Blinded', value: 'Cannot see, fails sight checks' },
    { label: 'Charmed', value: 'Cannot attack the charmer' },
    { label: 'Deafened', value: 'Cannot hear, fails hearing checks' },
    { label: 'Frightened', value: 'Disadvantage while source is in sight' },
    { label: 'Grappled', value: 'Speed becomes 0 until released' },
    { label: 'Incapacitated', value: 'No actions or reactions, ends concentration' },
    { label: 'Invisible', value: 'Impossible to see without magic or a special sense' },
    { label: 'Paralyzed', value: 'Incapacitated, cannot move or speak' },
    { label: 'Petrified', value: 'Transformed into a solid inanimate substance' },
    { label: 'Poisoned', value: 'Giant spider, until a long rest' },
    { label: 'Prone', value: 'Can only crawl unless standing up' },
    { label: 'Restrained', value: 'Speed becomes 0, attacks have disadvantage' },
    { label: 'Stunned', value: 'Incapacitated, cannot move, speaks falteringly' },
    { label: 'Unconscious', value: 'Stays until hit points rise above 0' },
    { label: 'Slowed', value: 'Custom condition, 2 rounds left' },
];

type SheetDemoKind = 'short' | 'overflow' | 'footer';

const SHEET_DEMO_KINDS: readonly SheetDemoKind[] = ['short', 'overflow', 'footer'];

const SHEET_DEMO_META: Record<
    SheetDemoKind,
    {
        title: string;
        subtitle: string;
        sheetButton: string;
        panelButton: string;
        sheetStory: string;
    }
> = {
    short: {
        title: 'Hit points',
        subtitle: 'Brenna Duskhollow',
        sheetButton: 'Open short sheet',
        panelButton: 'Open short panel',
        sheetStory: 'Short sheet',
    },
    overflow: {
        title: 'Status',
        subtitle: 'Mudge Tealeaf',
        sheetButton: 'Open overflowing sheet',
        panelButton: 'Open overflowing panel',
        sheetStory: 'Overflowing sheet',
    },
    footer: {
        title: 'Rest',
        subtitle: 'Vesper Quill',
        sheetButton: 'Open sheet with footer',
        panelButton: 'Open panel with footer',
        sheetStory: 'Sheet with pinned footer',
    },
};

/** Interactive openers and static phone specimens for `BottomSheet`. */
function BottomSheetDemos({ initialActive = null }: { initialActive?: SheetDemoKind | null }) {
    const [active, setActive] = useState<SheetDemoKind | null>(initialActive);
    const meta = SHEET_DEMO_META[active ?? 'short'];

    return (
        <View testID="bottom-sheet-demos" style={styles.stack}>
            <Row>
                {SHEET_DEMO_KINDS.map((kind) => (
                    <SecondaryButton
                        key={kind}
                        size="medium"
                        label={SHEET_DEMO_META[kind].sheetButton}
                        onPress={() => setActive(kind)}
                    />
                ))}
            </Row>

            <BottomSheet
                open={active !== null}
                onClose={() => setActive(null)}
                title={meta.title}
                subtitle={meta.subtitle}
                footer={
                    active === 'footer' ? (
                        <PrimaryButton label="Take a short rest" onPress={() => setActive(null)} />
                    ) : undefined
                }
            >
                <ContainerBodyContent kind={active ?? 'short'} interactive />
            </BottomSheet>

            {SHEET_DEMO_KINDS.map((kind) => {
                const entry = SHEET_DEMO_META[kind];
                return (
                    <View key={kind} style={styles.plateStory}>
                        <Text style={[typography.smallLabel, styles.label]}>
                            {entry.sheetStory}
                        </Text>
                        <View
                            style={[
                                styles.sheetSpecimen,
                                kind === 'short' && styles.sheetSpecimenShort,
                            ]}
                        >
                            <View
                                aria-hidden
                                style={[StyleSheet.absoluteFill, styles.specimenScrim]}
                            />
                            <BottomSheetSurface
                                title={entry.title}
                                subtitle={entry.subtitle}
                                footer={
                                    kind === 'footer' ? (
                                        <PrimaryButton label="Take a short rest" />
                                    ) : undefined
                                }
                            >
                                <ContainerBodyContent kind={kind} />
                            </BottomSheetSurface>
                        </View>
                    </View>
                );
            })}
        </View>
    );
}

function PanelOpenerButton({
    buttonRef,
    testID,
    label,
    onPress,
}: {
    buttonRef: (node: ViewInstance | null) => void;
    testID: string;
    label: string;
    onPress: () => void;
}) {
    const { focusVisible, handlers } = usePressFeedback();
    return (
        <Pressable
            ref={buttonRef}
            testID={testID}
            role="button"
            hitSlop={4}
            onPress={onPress}
            {...handlers}
            style={[styles.demoOpener, focusVisible && focusRings.card]}
        >
            <Text numberOfLines={1} style={[typography.buttonSecondary, styles.structural]}>
                {label}
            </Text>
        </Pressable>
    );
}

function StaticPanelSpecimen({
    label,
    stageHeight,
    playNote,
    playBody,
    isDesktop,
    panel,
}: {
    label: string;
    stageHeight: number;
    playNote?: string;
    playBody: string;
    isDesktop: boolean;
    panel: ReactNode;
}) {
    return (
        <PanelStage label={label} stageHeight={stageHeight}>
            <View style={styles.panelColumns}>
                <View style={styles.panelColumn}>
                    <Block title="Play" note={playNote} headingLevel={3}>
                        <Text style={[typography.subtitle, styles.body]}>{playBody}</Text>
                    </Block>
                </View>
                {isDesktop && <View style={styles.panelColumn} />}
                <View style={styles.panelColumn} />
            </View>
            <View
                style={[
                    styles.panelSpecimenSlot,
                    isDesktop ? styles.panelSpecimenDesktop : styles.panelSpecimenTablet,
                ]}
            >
                {panel}
            </View>
        </PanelStage>
    );
}

/** Interactive multi-column stage and static specimens for `SidePanel`. */
function SidePanelDemos() {
    const breakpoint = useBreakpoint();
    const { height } = useWindowDimensions();
    const [active, setActive] = useState<SheetDemoKind | null>(null);
    const [neighborTaps, setNeighborTaps] = useState(0);
    const [coveredTaps, setCoveredTaps] = useState(0);
    const coveredRef = useRef<ViewInstance>(null);
    const openerRefs = useRef<Partial<Record<SheetDemoKind, ViewInstance | null>>>({});
    const activeOpenerRef = useRef<ViewInstance | null>(null);

    if (breakpoint === 'phone') return <WideOnlyNote part="panel" />;

    const isDesktop = breakpoint === 'desktop';
    const isShortWindow = height < 480;
    const panelOpen = active !== null;
    const meta = SHEET_DEMO_META[active ?? 'short'];
    const openPanel = (kind: SheetDemoKind) => {
        activeOpenerRef.current = openerRefs.current[kind] ?? null;
        setActive(kind);
    };

    return (
        <View testID="side-panel-demos" style={styles.wideDemos}>
            <StaticPanelSpecimen
                label="Short panel (Hit points)"
                stageHeight={270}
                playNote="Visible beside panel"
                playBody="Resources and attacks remain visible beside the panel."
                isDesktop={isDesktop}
                panel={
                    <SidePanelSurface
                        title="Hit points"
                        subtitle="Brenna Duskhollow"
                        closeLabel="Close hit points"
                        headingLevel={3}
                    >
                        <ContainerBodyContent kind="short" />
                    </SidePanelSurface>
                }
            />

            <StaticPanelSpecimen
                label="Panel with pinned footer (Rest)"
                stageHeight={340}
                playNote="Visible beside panel"
                playBody="Resources and attacks remain visible beside the panel."
                isDesktop={isDesktop}
                panel={
                    <SidePanelSurface
                        title="Rest"
                        subtitle="Vesper Quill"
                        closeLabel="Close rest"
                        headingLevel={3}
                        headerExtra={
                            <Text style={[typography.smallLabel, styles.onPlate]}>
                                Short rest · Long rest
                            </Text>
                        }
                        footer={<PrimaryButton label="Take a short rest" />}
                    >
                        <ContainerBodyContent kind="footer" />
                    </SidePanelSurface>
                }
            />

            <StaticPanelSpecimen
                label="Overflowing panel (Status)"
                stageHeight={340}
                playNote="Visible beside panel"
                playBody="Play stays usable while long Status content scrolls."
                isDesktop={isDesktop}
                panel={
                    <SidePanelSurface
                        title="Status"
                        subtitle="Mudge Tealeaf"
                        closeLabel="Close status"
                        headingLevel={3}
                    >
                        <ContainerBodyContent kind="overflow" />
                    </SidePanelSurface>
                }
            />

            <StaticPanelSpecimen
                label="Short window compact header"
                stageHeight={260}
                playBody="Short landscape window under 480 points tall."
                isDesktop={false}
                panel={
                    <SidePanelSurface
                        title="Rest"
                        subtitle="Brenna Duskhollow"
                        closeLabel="Close rest"
                        headingLevel={3}
                        compact
                        headerExtra={
                            <Text style={[typography.smallLabel, styles.onPlate]}>
                                Short / Long
                            </Text>
                        }
                        footer={<PrimaryButton label="Take a short rest" />}
                    >
                        <ContainerBodyContent kind="short" />
                    </SidePanelSurface>
                }
            />

            <PanelStage
                label="Interactive panel over live columns"
                testID="side-panel-interactive"
                stageHeight={isShortWindow ? Math.max(240, height - 96) : 500}
            >
                <View style={styles.panelColumns}>
                    <ScrollView
                        testID="side-panel-live-column"
                        nestedScrollEnabled
                        keyboardShouldPersistTaps="handled"
                        style={styles.panelColumn}
                        contentContainerStyle={styles.panelColumnContent}
                    >
                        <Block title="Play" note="Stays live" headingLevel={3}>
                            <View style={styles.stack}>
                                {SHEET_DEMO_KINDS.map((kind) => (
                                    <PanelOpenerButton
                                        key={kind}
                                        buttonRef={(node) => {
                                            openerRefs.current[kind] = node;
                                        }}
                                        testID={`open-${kind}-panel`}
                                        label={SHEET_DEMO_META[kind].panelButton}
                                        onPress={() => openPanel(kind)}
                                    />
                                ))}
                                <SecondaryButton
                                    size="small"
                                    label={`Neighbor taps: ${neighborTaps}`}
                                    onPress={() => setNeighborTaps((count) => count + 1)}
                                />
                            </View>
                        </Block>
                    </ScrollView>
                    {isDesktop && (
                        <View style={styles.panelColumn}>
                            <Block title="Stats" note="Stays live" headingLevel={3}>
                                <Text style={[typography.subtitle, styles.body]}>
                                    Play and Stats remain usable while the side panel is open.
                                </Text>
                            </Block>
                        </View>
                    )}
                    <View
                        ref={coveredRef}
                        testID="side-panel-covered-column"
                        style={styles.panelColumn}
                    >
                        <View
                            style={[styles.safeArea, coveredContentStyle(panelOpen)]}
                            {...coveredAreaProps(panelOpen)}
                        >
                            <Block title="Spells" note="Covered when open" headingLevel={3}>
                                <SecondaryButton
                                    size="small"
                                    label={`Covered taps: ${coveredTaps}`}
                                    onPress={() => setCoveredTaps((count) => count + 1)}
                                />
                            </Block>
                        </View>
                    </View>
                </View>
                <SidePanel
                    key={active ?? 'closed'}
                    open={panelOpen}
                    onClose={() => setActive(null)}
                    title={meta.title}
                    subtitle={meta.subtitle}
                    closeLabel={`Close ${meta.title.toLowerCase()}`}
                    headingLevel={3}
                    coveredRefs={[coveredRef]}
                    returnFocusTo={activeOpenerRef}
                    headerExtra={
                        active === 'footer' ? (
                            <Text style={[typography.smallLabel, styles.onPlate]}>
                                Short / Long
                            </Text>
                        ) : undefined
                    }
                    footer={
                        active === 'footer' ? (
                            <PrimaryButton
                                label="Take a short rest"
                                onPress={() => setActive(null)}
                            />
                        ) : undefined
                    }
                >
                    <ContainerBodyContent kind={active ?? 'short'} interactive />
                </SidePanel>
            </PanelStage>
        </View>
    );
}

function PanelStage({
    label,
    stageHeight,
    testID,
    children,
}: {
    label: string;
    stageHeight: number;
    testID?: string;
    children: ReactNode;
}) {
    return (
        <View style={styles.plateStory}>
            <Text style={[typography.smallLabel, styles.label, styles.stripLabel]}>{label}</Text>
            <View testID={testID} style={[styles.panelStage, { height: stageHeight }]}>
                {children}
            </View>
        </View>
    );
}

/** Shared placeholder body content for the container demos (real pads arrive in later steps). */
function ContainerBodyContent({
    kind,
    interactive = false,
}: {
    kind: SheetDemoKind;
    interactive?: boolean;
}) {
    const [note, setNote] = useState('');

    if (kind === 'short') {
        return (
            <View style={styles.demoBody}>
                <Text style={[typography.rowName, styles.name]}>Brenna is at 0 hit points.</Text>
                <Text style={[typography.body, styles.body]}>
                    Unconscious was added, and concentration on Hex ended. Healing wakes Brenna on
                    4/44.
                </Text>
                {interactive && (
                    <TextInput
                        value={note}
                        onChangeText={setNote}
                        placeholder="Quick note"
                        placeholderTextColor={colors.dim}
                        aria-label="Quick note"
                        style={[typography.input, styles.demoInput]}
                    />
                )}
            </View>
        );
    }

    const items = kind === 'footer' ? OVERFLOW_ITEMS.slice(0, 8) : OVERFLOW_ITEMS;
    return (
        <View style={styles.demoBody}>
            {items.map((item) => (
                <View key={item.label} style={styles.demoRow}>
                    <Text style={[typography.rowName, styles.name]}>{item.label}</Text>
                    <Text style={[typography.subtitle, styles.path]}>{item.value}</Text>
                </View>
            ))}
        </View>
    );
}

function PlateStory({ label, children }: { label: string; children: ReactNode }) {
    const isPhone = useBreakpoint() === 'phone';

    return (
        <View style={styles.plateStory}>
            <Text style={[typography.smallLabel, styles.label]}>{label}</Text>
            <View style={isPhone ? styles.phonePreviewBleed : styles.phonePreview}>{children}</View>
        </View>
    );
}

function SidePanelViewportPreview({ kind }: { kind: SheetDemoKind }) {
    const isDesktop = useBreakpoint() === 'desktop';
    const { height } = useWindowDimensions();
    const [open, setOpen] = useState(true);
    const coveredRef = useRef<ViewInstance>(null);
    const meta = SHEET_DEMO_META[kind];

    return (
        <View style={styles.viewportPreview}>
            <View style={styles.panelColumns}>
                <View style={styles.panelColumn}>
                    <Block title="Play" note="Stays live" headingLevel={2}>
                        <Text style={[typography.subtitle, styles.body]}>
                            Resources and actions remain usable beside the open side panel.
                        </Text>
                    </Block>
                </View>
                {isDesktop && (
                    <View style={styles.panelColumn}>
                        <Block title="Stats" note="Stays live" headingLevel={2}>
                            <Text style={[typography.subtitle, styles.body]}>
                                Ability scores and skills stay live on desktop while the panel
                                covers column three.
                            </Text>
                        </Block>
                    </View>
                )}
                <View ref={coveredRef} style={styles.panelColumn}>
                    <View
                        style={[styles.safeArea, coveredContentStyle(open)]}
                        {...coveredAreaProps(open)}
                    >
                        <Block title="Spells" note="Covered when open" headingLevel={2}>
                            <Text style={[typography.subtitle, styles.body]}>
                                Covered column content.
                            </Text>
                        </Block>
                    </View>
                </View>
            </View>
            <SidePanel
                open={open}
                onClose={() => setOpen(false)}
                title={meta.title}
                subtitle={meta.subtitle}
                closeLabel={`Close ${meta.title.toLowerCase()}`}
                coveredRefs={[coveredRef]}
                headerExtra={
                    kind === 'footer' ? (
                        <Text style={[typography.smallLabel, styles.onPlate]}>
                            {height < 480 ? 'Short / Long' : 'Short rest · Long rest'}
                        </Text>
                    ) : undefined
                }
                footer={
                    kind === 'footer' ? (
                        <PrimaryButton label="Take a short rest" onPress={() => setOpen(false)} />
                    ) : undefined
                }
            >
                <ContainerBodyContent kind={kind} interactive />
            </SidePanel>
        </View>
    );
}

function parseContainerPreview(
    section?: string,
): { target: 'BottomSheet' | 'SidePanel'; kind: SheetDemoKind } | null {
    if (!section || !section.includes(':')) return null;
    const [target, kind] = section.split(':');
    if (
        (target === 'BottomSheet' || target === 'SidePanel') &&
        SHEET_DEMO_KINDS.includes(kind as SheetDemoKind)
    ) {
        return { target, kind: kind as SheetDemoKind };
    }
    return null;
}

/**
 * Every shared component, rendered live with its variants, so they can be checked in the app
 * before a screen uses them.
 *
 * @param props.section - One component name from `ENTRIES`, a comma-separated list of names, or a
 *   `BottomSheet:<kind>` / `SidePanel:<kind>` preview token. Shows all when unset.
 */
export function ComponentLibrary({ section }: { section?: string }) {
    const isPhone = useBreakpoint() === 'phone';
    const preview = parseContainerPreview(section);
    if (preview) {
        return (
            <Paper>
                <SafeAreaView style={styles.safeArea}>
                    {preview.target === 'BottomSheet' ? (
                        <View style={styles.contentPhone}>
                            <Block title="Play" headingLevel={2}>
                                <Text style={[typography.subtitle, styles.body]}>
                                    Dimmed page content behind the open phone bottom sheet.
                                </Text>
                            </Block>
                            <BottomSheetDemos initialActive={preview.kind} />
                        </View>
                    ) : (
                        <SidePanelViewportPreview kind={preview.kind} />
                    )}
                </SafeAreaView>
            </Paper>
        );
    }

    const selected = section ? new Set(section.split(',')) : null;
    const entries = selected ? ENTRIES.filter(({ name }) => selected.has(name)) : ENTRIES;

    return (
        <Paper>
            <SafeAreaView style={styles.safeArea}>
                <ScrollView
                    testID="component-library-scroll"
                    contentContainerStyle={[styles.content, isPhone && styles.contentPhone]}
                >
                    <View style={[styles.column, styles.header]}>
                        <Heading
                            level={1}
                            style={[
                                isPhone ? typography.titlePhone : typography.titleDesktop,
                                styles.onPlate,
                            ]}
                        >
                            Component library
                        </Heading>
                    </View>
                    {entries.map((entry) => (
                        <Section key={entry.name} entry={entry} isPhone={isPhone} />
                    ))}
                </ScrollView>
            </SafeAreaView>
        </Paper>
    );
}

/**
 * A card for one component: its name, path, description and demo.
 *
 * @param props.entry - The component name, source path, description, and examples to show.
 * @param props.isPhone - Whether to use the smaller phone heading and body text, and keep every demo
 *   inside its card.
 */
function Section({ entry, isPhone }: { entry: Entry; isPhone: boolean }) {
    const fullWidth = entry.fullWidth && !isPhone;
    const card = (
        <View style={[styles.column, styles.section]}>
            <Heading
                level={2}
                style={[isPhone ? typography.namePhone : typography.nameDesktop, styles.name]}
            >
                {entry.name}
            </Heading>
            <Text style={[typography.subtitle, styles.path]}>{entry.path}</Text>
            {entry.description && (
                <Text style={[typography.subtitle, styles.body]}>{entry.description}</Text>
            )}
            {!fullWidth && <View style={styles.demo}>{entry.demo()}</View>}
        </View>
    );
    if (!fullWidth) return card;

    return (
        <View>
            {card}
            <View testID="full-width-demo" style={[styles.demo, styles.fullWidth]}>
                {entry.demo()}
            </View>
        </View>
    );
}

/** Lays variants side by side, wrapping when they run out of room. */
function Row({ children }: { children: ReactNode }) {
    return <View style={styles.row}>{children}</View>;
}

/**
 * One variant of a component with a small label above it. `wide` gives it a card's width.
 *
 * @param props.label - The text identifying this component variant.
 * @param props.wide - Whether the example should stretch across the available row width.
 * @param props.onPlate - Whether the label sits on a structural plate and needs light ink.
 * @param props.children - The live component example to show below its label.
 */
function Variant({
    label,
    wide = false,
    onPlate = false,
    children,
}: {
    label: string;
    wide?: boolean;
    onPlate?: boolean;
    children: ReactNode;
}) {
    return (
        <View style={[styles.variant, wide && styles.variantWide]}>
            <Text style={[typography.smallLabel, onPlate ? styles.onPlate : styles.label]}>
                {label}
            </Text>
            {children}
        </View>
    );
}

/** Space around the page's contents from 720 points wide. */
const PAGE_PADDING = 24;

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    content: {
        gap: 24,
        padding: PAGE_PADDING,
        paddingBottom: 48,
    },
    contentPhone: {
        gap: 18,
        padding: 12,
    },
    column: {
        width: '100%',
        maxWidth: 972,
        alignSelf: 'center',
    },
    header: {
        padding: 20,
        backgroundColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    onPlate: {
        color: colors.onStructural,
    },
    section: {
        padding: 18,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    name: {
        color: colors.text,
    },
    path: {
        marginTop: 2,
        color: colors.dim,
    },
    body: {
        marginTop: 6,
        color: colors.text,
    },
    demo: {
        marginTop: 18,
    },
    // Reaches past the page's padding to its edges.
    fullWidth: {
        marginHorizontal: -PAGE_PADDING,
    },
    stack: {
        gap: 18,
    },
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'flex-start',
        gap: 24,
    },
    variant: {
        alignItems: 'flex-start',
        gap: 10,
    },
    variantWide: {
        alignItems: 'stretch',
        width: '100%',
        maxWidth: 342,
    },
    label: {
        color: colors.dim,
    },
    paperFrame: {
        height: 120,
        borderWidth: 2,
        borderColor: colors.rule,
    },
    paperDemo: {
        padding: 14,
    },
    pressableDemo: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    structural: {
        color: colors.structural,
    },
    plate: {
        alignItems: 'flex-start',
        gap: 14,
        padding: 18,
        backgroundColor: colors.structural,
    },
    plateFrame: {
        alignItems: 'stretch',
        width: '100%',
        maxWidth: 390,
    },
    plateButton: {
        marginBottom: 4,
    },
    badgeHost: {
        position: 'relative',
        width: 46,
        height: 46,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    railDemo: {
        flexDirection: 'row',
        gap: 8,
    },
    wideDemos: {
        gap: 24,
    },
    stripLabel: {
        paddingHorizontal: PAGE_PADDING,
    },
    plateStory: {
        gap: 10,
    },
    // Pulls blocks out to nearly the width they have on the sheet, which the Section's padding and
    // border would narrow.
    blocks: {
        gap: 18,
        maxWidth: 366,
        marginHorizontal: -12,
    },
    stripDemo: {
        gap: 10,
        maxWidth: 366,
        marginHorizontal: -12,
        paddingVertical: 12,
    },
    phonePreview: {
        width: '100%',
        maxWidth: 390,
    },
    // Bleeds to the Section's inner border on phone so plate demos match the real 390-point width.
    phonePreviewBleed: {
        marginHorizontal: -18,
    },
    sheetSpecimen: {
        position: 'relative',
        width: '100%',
        maxWidth: 390,
        height: 360,
        justifyContent: 'flex-end',
        paddingTop: 96,
        overflow: 'hidden',
        backgroundColor: colors.paper,
        borderWidth: 2,
        borderColor: colors.rule,
    },
    sheetSpecimenShort: {
        height: 300,
    },
    specimenScrim: {
        backgroundColor: colors.scrim,
    },
    panelStage: {
        position: 'relative',
        backgroundColor: colors.paper,
        borderTopWidth: 2,
        borderBottomWidth: 2,
        borderColor: colors.rule,
        overflow: 'hidden',
    },
    viewportPreview: {
        flex: 1,
        position: 'relative',
    },
    panelColumns: {
        flex: 1,
        flexDirection: 'row',
        gap: 16,
        padding: 16,
    },
    panelColumn: {
        flex: 1,
        minWidth: 0,
        minHeight: 0,
    },
    panelColumnContent: {
        paddingBottom: 8,
    },
    panelSpecimenSlot: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
    },
    panelSpecimenDesktop: {
        width: 484,
    },
    panelSpecimenTablet: {
        width: '50%',
    },
    demoBody: {
        paddingHorizontal: 8,
        gap: 10,
    },
    demoRow: {
        paddingTop: 8,
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    demoOpener: {
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        paddingVertical: 9,
        paddingHorizontal: 14,
    },
    demoInput: {
        minHeight: 44,
        paddingHorizontal: 11,
        paddingVertical: 9,
        backgroundColor: colors.wash,
        borderWidth: 1.5,
        borderColor: colors.rule,
        color: colors.text,
    },
});
