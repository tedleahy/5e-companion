import { use, useRef, useState } from 'react';
import {
    Platform,
    Pressable,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type TextInstance,
    type ViewInstance,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { CharacterSheet } from '@/api/character-sheet';
import type { Breakpoint } from '@/hooks/use-breakpoint';
import { useFocusVisible, usePressFeedback } from '@/hooks/use-press-feedback';
import { useSidePadding } from '@/hooks/use-side-padding';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, dropShadow, fonts } from '@/theme';

import { focusView } from './sheet-containers/focus';
import { SurfaceContext } from './sheet-containers/surface-context';
import { coveredProps } from './side-panel';
import { FocusKeeper } from './focus-keeper';
import { focusRings } from './focus-ring';
import { Heading, type HeadingLevel } from './heading';
import { HitArea, type HitSlop } from './hit-area';
import { SHEET_MAX_WIDTH } from './sheet-plate/plate-frame';

/** The five sections of a character sheet with their labels, in display order. */
export const SHEET_TABS = [
    { key: 'play', label: 'Play' },
    { key: 'stats', label: 'Stats' },
    { key: 'spells', label: 'Spells' },
    { key: 'gear', label: 'Gear' },
    { key: 'character', label: 'Character' },
] as const;

/** One section of a character sheet. */
export type SheetTab = (typeof SHEET_TABS)[number]['key'];

type TabDefinition = (typeof SHEET_TABS)[number];

/** Whether a character has a Spells section: a way to cast, or a spell from something like an item. */
export function hasSpellAccess({
    spellcasting,
    spells,
}: Pick<CharacterSheet, 'spellcasting' | 'spells'>): boolean {
    return spellcasting.length > 0 || spells.length > 0;
}

/** The sections each layout always shows, each in a column of its own. */
const PERMANENT_SECTIONS: Record<Breakpoint, readonly SheetTab[]> = {
    phone: [],
    tablet: ['play'],
    tabletLandscape: ['play'],
    desktop: ['play', 'stats'],
};

/**
 * Splits a character's sections into the ones a layout always shows and the ones chosen by tab,
 * each in display order.
 *
 * @param layout - The window's layout, from `useBreakpoint()`.
 * @param hasSpells - Whether the character has spell access. Without it there's no Spells section.
 */
export function sheetSections(layout: Breakpoint, hasSpells: boolean) {
    const sections = SHEET_TABS.filter(({ key }) => hasSpells || key !== 'spells');
    const isPermanent = ({ key }: TabDefinition) => PERMANENT_SECTIONS[layout].includes(key);

    return {
        permanent: sections.filter(isPermanent),
        tabs: sections.filter((section) => !isPermanent(section)),
    };
}

type SelectedSheetTabOptions = {
    layout: Breakpoint;
    hasSpells: boolean;
    requested?: SheetTab;
};

/**
 * The tab to show as selected. Keep the player's request and call this on each render, instead of
 * storing its result: a request that one layout can't meet applies again once the window changes
 * back.
 *
 * @param options.layout - The window's layout, from `useBreakpoint()`.
 * @param options.hasSpells - Whether the character has spell access.
 * @param options.requested - The section the player or the link chose. The layout's default is used
 *   when it's left out, always on screen already, or Spells for a character without spells.
 */
export function selectedSheetTab({
    layout,
    hasSpells,
    requested,
}: SelectedSheetTabOptions): SheetTab {
    const { tabs } = sheetSections(layout, hasSpells);
    const tab = tabs.find(({ key }) => key === requested);
    if (tab) return tab.key;

    // Play fills a phone or has its own column, so a wide sheet opens Spells beside it.
    return layout !== 'phone' && hasSpells ? 'spells' : tabs[0].key;
}

/** The most labels grow with the system text size. Five tabs still fit a 320-wide phone. */
const MAX_LABEL_SCALE = 1.4;

/** The narrowest window where equal tabs have room for "Character", and the design's phone width. */
const MIN_EQUAL_TABS_WIDTH = 390;

/** Brings a 40-point desktop tab up to 44. */
const DESKTOP_TAB_HIT_SLOP: HitSlop = { top: 2, bottom: 2 };

type SheetTabsProps = {
    activeTab: SheetTab;
    onSelect: (tab: SheetTab) => void;
    includeSpells?: boolean;
    layout?: Breakpoint;
    headingLevel?: HeadingLevel;
    panelId?: string;
    covered?: boolean;
};

type WebKeyEvent = {
    key: string;
    preventDefault: () => void;
};

/** A tab button as React Native Web hands it over: the DOM element, which focuses on request. */
type WebFocusable = { focus: (options?: { preventScroll?: boolean }) => void };

/**
 * The attached navigation under a character sheet's header plate. On a phone it's a bar with a tab
 * for every section. Wider layouts make it a strip: a heading above each column that never changes,
 * then the tabs for the last column. Spells is left out for characters without spellcasting.
 * Uses roving `tabIndex` and arrow/Home/End keyboard navigation on web.
 *
 * @param props.activeTab - The currently selected tab, from `selectedSheetTab` on a wide layout.
 * @param props.onSelect - Called with the chosen tab when pressed or navigated by keyboard.
 * @param props.includeSpells - Whether to include the Spells tab. Defaults to true.
 * @param props.layout - Which layout to draw. Defaults to the phone's bar. Changing it keeps the
 *   tabs both layouts have mounted, with their keyboard focus.
 * @param props.headingLevel - The depth of the strip's headings. Defaults to 2, under the
 *   character's name.
 * @param props.panelId - The id of the selected tab's panel, which ties the two together on the web.
 * @param props.covered - Whether a side panel is over the tabs, which can't be reached then. Defaults
 *   to false.
 */
export function SheetTabs({
    activeTab,
    onSelect,
    includeSpells = true,
    layout = 'phone',
    headingLevel = 2,
    panelId,
    covered = false,
}: SheetTabsProps) {
    const { permanent, tabs: visibleTabs } = sheetSections(layout, includeSpells);
    const wide = layout !== 'phone';
    // The strip's contents have their own padding inside this. The phone's bar is its own contents.
    const sidePadding = useSidePadding(wide ? 0 : 12);
    const scale = useTextScale(MAX_LABEL_SCALE);
    const { width } = useWindowDimensions();
    // Equal tabs would split "Character" across two lines here, so each tab fits its own word.
    const fitsText = !wide && (scale > 1 || width < MIN_EQUAL_TABS_WIDTH);
    const [stripTabsWidth, setStripTabsWidth] = useState(0);
    const [characterLabelWidth, setCharacterLabelWidth] = useState(0);
    const rovingTab = visibleTabs.some((tab) => tab.key === activeTab)
        ? activeTab
        : visibleTabs[0].key;
    const tabRefs = useRef<Partial<Record<SheetTab, ViewInstance | null>>>({});
    const headingRefs = useRef<Partial<Record<SheetTab, TextInstance | null>>>({});
    const rootRef = useRef<ViewInstance>(null);
    const { opened } = use(SurfaceContext);

    const pressTab = (tab: SheetTab) => {
        onSelect(tab);
        // This closes a side panel, and Android would then give its focus to a control on the plate.
        if (opened) focusView(tabRefs.current[tab] ?? null);
    };

    // Resizing swaps a section's tab for a heading or back, and a refresh can drop Spells.
    const replaceFocus = (removed: Element) => {
        const section = removed.getAttribute(SECTION_ATTRIBUTE) as SheetTab;
        const heir = headingRefs.current[section] ?? tabRefs.current[rovingTab];
        // preventScroll stops the browser scrolling the sheet to the tab bar.
        (heir as unknown as WebFocusable | null)?.focus({ preventScroll: true });
    };

    const handleKeyDown = (index: number, event: WebKeyEvent) => {
        let nextIndex: number | null = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % visibleTabs.length;
        else if (event.key === 'ArrowLeft')
            nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = visibleTabs.length - 1;

        if (nextIndex === null) return;
        event.preventDefault();
        const nextTab = visibleTabs[nextIndex].key;
        onSelect(nextTab);
        tabRefs.current[nextTab]?.focus();
    };

    return (
        <View
            ref={rootRef}
            testID={wide ? 'sheet-strip' : undefined}
            style={wide && [styles.strip, sidePadding]}
        >
            <FocusKeeper within={rootRef} onFocusRemoved={replaceFocus}>
                <View
                    testID={wide ? 'sheet-strip-columns' : undefined}
                    style={
                        wide && [
                            styles.columns,
                            layout === 'desktop' ? styles.columnsDesktop : styles.columnsTablet,
                        ]
                    }
                >
                    {permanent.map(({ key, label }) => (
                        <View key={key} style={styles.column}>
                            <TabIcon tab={key} color={colors.onStructural} />
                            <StripHeading
                                section={key}
                                level={headingLevel}
                                label={label}
                                headingRef={(node) => {
                                    headingRefs.current[key] = node;
                                }}
                            />
                        </View>
                    ))}
                    <View
                        role="tablist"
                        aria-label="Sheet sections"
                        onLayout={({ nativeEvent }) => setStripTabsWidth(nativeEvent.layout.width)}
                        style={
                            wide
                                ? [
                                      styles.stripTabs,
                                      layout === 'desktop' && styles.stripTabsDesktop,
                                  ]
                                : [styles.bar, sidePadding]
                        }
                    >
                        {visibleTabs.map((tab, index) => (
                            <TabButton
                                key={tab.key}
                                tab={tab}
                                layout={layout}
                                scale={scale}
                                fitsText={fitsText}
                                grow={
                                    // Text back at its normal size leaves its last measurement behind.
                                    wide && scale > 1 && tab.key === 'character'
                                        ? characterGrow(
                                              stripTabsWidth,
                                              visibleTabs.length,
                                              characterLabelWidth +
                                                  (isInline(layout)
                                                      ? INLINE_TAB_EXTRA
                                                      : STACKED_TAB_EXTRA),
                                          )
                                        : 1
                                }
                                selected={tab.key === activeTab}
                                focusable={tab.key === rovingTab}
                                panelId={tab.key === activeTab ? panelId : undefined}
                                covered={covered}
                                tabRef={(node) => {
                                    tabRefs.current[tab.key] = node;
                                }}
                                onPress={() => pressTab(tab.key)}
                                onKeyDown={(event) => handleKeyDown(index, event)}
                            />
                        ))}
                    </View>
                    {/* Android's letter widths change with the screen's density, so nothing but drawing
                    the longest label, in the bold it has when selected, says how much room it needs. */}
                    {wide && scale > 1 && (
                        <Text
                            aria-hidden
                            testID="sheet-tab-measure"
                            allowFontScaling={false}
                            onLayout={({ nativeEvent }) =>
                                setCharacterLabelWidth(nativeEvent.layout.width)
                            }
                            style={[
                                scaleText(labelText(layout), scale),
                                styles.labelSelected,
                                styles.measure,
                            ]}
                        >
                            Character
                        </Text>
                    )}
                </View>
            </FocusKeeper>
        </View>
    );
}

/**
 * The `flexGrow` that gives the strip's "Character" tab room for its word, where every other tab
 * has 1. It's 1 too, for equal tabs, unless enlarged text needs more than an equal share.
 *
 * It has to be `flexGrow`: Android adds a `minWidth` to the tab's share instead of counting it as
 * part of it.
 *
 * @param width - The width all the tabs share, in points. Zero until it's measured.
 * @param count - How many tabs share it.
 * @param needed - The width that fits the tab's word, in points.
 */
function characterGrow(width: number, count: number, needed: number): number {
    const left = width - TAB_GAP * (count - 1) - needed;
    if (left <= 0) return 1;

    return Math.max(1, (needed * (count - 1)) / left);
}

/** Whether a layout puts each tab's icon beside its label rather than above it. */
function isInline(layout: Breakpoint): boolean {
    return layout === 'tabletLandscape' || layout === 'desktop';
}

/** A tab label's size in a layout, before the system text size is applied. */
function labelText(layout: Breakpoint) {
    return isInline(layout) ? INLINE_LABEL_TEXT : LABEL_TEXT;
}

/** The DOM attribute on each tab and heading that names its section, on the web. */
const SECTION_ATTRIBUTE = 'data-sheet-section';

/** Web props that name a tab or heading's section, as `SECTION_ATTRIBUTE`. */
function sectionProps(section: SheetTab): object {
    return { dataSet: { sheetSection: section } };
}

type StripHeadingProps = {
    section: SheetTab;
    level: HeadingLevel;
    label: string;
    headingRef: (node: TextInstance | null) => void;
};

/**
 * The name above a column that's always on screen. It can take keyboard focus from the tab it
 * replaces when the window widens, but isn't a stop for the Tab key.
 *
 * @param props.section - The section's key.
 * @param props.level - The heading's depth.
 * @param props.label - The section's name.
 * @param props.headingRef - Given the text on the page, which focuses on request.
 */
function StripHeading({ section, level, label, headingRef }: StripHeadingProps) {
    const { focusVisible, handlers } = useFocusVisible();
    // React Native's types leave these out of Text, and only the web uses them.
    const webProps =
        Platform.OS === 'web'
            ? ({ tabIndex: -1, ...sectionProps(section), ...handlers } as object)
            : undefined;

    return (
        <Heading
            ref={headingRef}
            level={level}
            style={[styles.heading, focusVisible && focusRings.plate]}
            {...webProps}
        >
            {label}
        </Heading>
    );
}

type TabButtonProps = {
    tab: TabDefinition;
    layout: Breakpoint;
    scale: number;
    fitsText: boolean;
    grow: number;
    selected: boolean;
    focusable: boolean;
    panelId?: string;
    covered: boolean;
    tabRef: (node: ViewInstance | null) => void;
    onPress: () => void;
    onKeyDown: (event: WebKeyEvent) => void;
};

function TabButton({
    tab,
    layout,
    scale,
    fitsText,
    grow,
    selected,
    focusable,
    panelId,
    covered,
    tabRef,
    onPress,
    onKeyDown,
}: TabButtonProps) {
    const inline = isInline(layout);
    const hitSlop = layout === 'desktop' ? DESKTOP_TAB_HIT_SLOP : undefined;
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const ink = selected ? colors.structural : colors.onStructural;
    const { style: coveredStyle, ...coveredWebProps } = coveredProps(covered);
    // Roving tabIndex is web-only: on Android React Native maps tabIndex=-1 to focusable=false,
    // which clears the click listener and blocks TalkBack activation.
    const webProps =
        Platform.OS === 'web'
            ? ({
                  tabIndex: focusable ? 0 : -1,
                  'aria-controls': panelId,
                  onKeyDown,
                  ...sectionProps(tab.key),
              } as object)
            : undefined;

    return (
        <Pressable
            ref={tabRef}
            testID={`sheet-tab-${tab.key}`}
            role="tab"
            aria-selected={selected}
            hitSlop={hitSlop}
            onPress={onPress}
            {...handlers}
            style={[
                styles.tab,
                layout === 'tablet' && styles.tabPortrait,
                inline && styles.tabInline,
                layout === 'desktop' && styles.tabDesktop,
                fitsText && styles.tabFitsText,
                { flexGrow: grow },
                selected ? styles.tabSelected : styles.tabIdle,
                pressed && { boxShadow: `inset 0 0 0 2px ${ink}` },
                focusVisible && focusRings.plate,
                coveredStyle,
            ]}
            {...webProps}
            {...coveredWebProps}
        >
            {hitSlop && <HitArea hitSlop={hitSlop} />}
            <TabIcon tab={tab.key} color={ink} />
            <Text
                allowFontScaling={false}
                style={[
                    scaleText(labelText(layout), scale),
                    selected ? styles.labelSelected : styles.labelIdle,
                ]}
            >
                {tab.label}
            </Text>
        </Pressable>
    );
}

function TabIcon({ tab, color }: { tab: SheetTab; color: string }) {
    return (
        <Svg
            aria-hidden
            testID={`tab-icon-${tab}`}
            width={16}
            height={16}
            viewBox="0 0 16 16"
            fill="none"
            strokeWidth={1.8}
        >
            {tab === 'play' && <Path d="M13 3 5.5 10.5M3.5 8.5l4 4M5 11l-2.5 2.5" stroke={color} />}
            {tab === 'stats' && (
                <>
                    <Path d="M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z" stroke={color} />
                    <Path d="M8 4.8l3 5.2H5z" stroke={color} />
                </>
            )}
            {tab === 'spells' && (
                <Path
                    d="M8 2.5c.5 3 1.5 4.5 5 5-3.5.5-4.5 2-5 5-.5-3-1.5-4.5-5-5 3.5-.5 4.5-2 5-5z"
                    stroke={color}
                />
            )}
            {tab === 'gear' && (
                <>
                    <Path d="M3.5 6.5h9l-.8 7h-7.4z" stroke={color} />
                    <Path d="M6 6.5V5a2 2 0 0 1 4 0v1.5" stroke={color} />
                </>
            )}
            {tab === 'character' && (
                <>
                    <Circle cx="8" cy="5.3" r="2.6" stroke={color} />
                    <Path d="M3 14c.6-3 2.5-4.6 5-4.6s4.4 1.6 5 4.6" stroke={color} />
                </>
            )}
        </Svg>
    );
}

/** Label size before the system text size is applied. */
const LABEL_TEXT = { fontSize: 11.5, lineHeight: 13.2 };

/** The same for a label beside its icon. */
const INLINE_LABEL_TEXT = { fontSize: 12.5, lineHeight: 14.4 };

/** The space between two tabs, in points. */
const TAB_GAP = 5;

/**
 * What a tab needs beside its label's width, in points: 2 of padding at each side, and 1 because
 * its edges round to whole pixels.
 */
const STACKED_TAB_EXTRA = 5;

/** The same with the icon beside the label: 4 of padding at each side, 16 of icon, a gap of 7, and 1. */
const INLINE_TAB_EXTRA = 32;

// The columns and tabs share space with `width: 0` where `flexBasis: 0` would be usual. Android reads
// a view's flexBasis only once, so they couldn't change between sharing space and fitting their text.
const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        gap: TAB_GAP,
        paddingTop: 2,
        paddingBottom: 9,
        backgroundColor: colors.structural,
        boxShadow: dropShadow(5, 'accent'),
    },
    strip: {
        paddingTop: 2,
        paddingBottom: 9,
        backgroundColor: colors.structural,
        boxShadow: dropShadow(5, 'accent'),
    },
    columns: {
        flexDirection: 'row',
        width: '100%',
        maxWidth: SHEET_MAX_WIDTH,
        alignSelf: 'center',
    },
    columnsTablet: {
        paddingHorizontal: 28,
        columnGap: 40,
    },
    columnsDesktop: {
        paddingHorizontal: 34,
        columnGap: 48,
    },
    column: {
        flexDirection: 'row',
        flexGrow: 1,
        flexShrink: 1,
        width: 0,
        minWidth: 0,
        alignItems: 'center',
        gap: 8,
    },
    heading: {
        fontFamily: fonts.bold,
        fontSize: 13,
        color: colors.onStructural,
    },
    stripTabs: {
        flexDirection: 'row',
        flexGrow: 1,
        flexShrink: 1,
        width: 0,
        minWidth: 0,
        gap: TAB_GAP,
    },
    // Holds the strip's height while a side panel hides the tabs.
    stripTabsDesktop: {
        minHeight: 40,
    },
    tab: {
        flexGrow: 1,
        flexShrink: 1,
        width: 0,
        minHeight: 44,
        paddingTop: 8,
        paddingBottom: 7,
        paddingHorizontal: 2,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
    },
    tabPortrait: {
        paddingTop: 6,
        paddingBottom: 5,
    },
    tabInline: {
        flexDirection: 'row',
        gap: 7,
        paddingTop: 0,
        paddingBottom: 0,
        paddingHorizontal: 4,
    },
    tabDesktop: {
        minHeight: 40,
    },
    tabFitsText: {
        width: 'auto',
    },
    tabIdle: {
        backgroundColor: colors.chipOnPlate,
    },
    tabSelected: {
        backgroundColor: colors.card,
    },
    labelIdle: {
        fontFamily: fonts.semiBold,
        color: colors.onStructural,
    },
    labelSelected: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
    measure: {
        position: 'absolute',
        opacity: 0,
    },
});
