import { Link } from 'expo-router';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import {
    Platform,
    ScrollView,
    StyleSheet,
    View,
    type LayoutChangeEvent,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewInstance,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CharacterSheet, SheetWarning } from '@/api/character-sheet';
import { ApiError, MissingConfigError } from '@/api/client';
import { SecondaryButton } from '@/components/buttons';
import { Paper } from '@/components/paper';
import { CompactSheetPlate } from '@/components/sheet-plate/compact-sheet-plate';
import { SHEET_MAX_WIDTH } from '@/components/sheet-plate/plate-frame';
import { PLATE_CONTROL_ATTRIBUTE } from '@/components/sheet-plate/plate-control';
import { SheetPlate } from '@/components/sheet-plate/sheet-plate';
import { SHEET_TABS, SheetTabs, type SheetTab } from '@/components/sheet-tabs';
import { WarningStrip } from '@/components/warning-strip';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useCharacterSheet } from '@/hooks/use-character-sheet';
import { CardScaleProvider } from '@/screens/characters/card-scale';
import {
    FailedNotice,
    Loading,
    MessageBody,
    MisconfiguredNotice,
    Notice,
    SignedOutNotice,
} from '@/screens/characters/list-messages';

import { CharacterTab } from './character';
import { GearTab } from './gear';
import { Plate } from './plate';
import { PlayTab } from './play';
import { SpellsTab } from './spells';
import { StatsTab } from './stats';

/** Width of a loaded sheet's centered column on screens wider than a phone, until step 2.3b. */
const PHONE_COLUMN_WIDTH = 390;

/** Scroll offset in points where the tall header snaps to the compact header. */
const COLLAPSE_SCROLL_Y = 56;

/** Scroll offset in points at or below which the compact header expands back to tall. */
const EXPAND_SCROLL_Y = 16;

/** Fallback tall plate height in points before layout measures the rendered plate. */
const DEFAULT_TALL_PLATE_HEIGHT = 246;

/** Fallback compact plate height in points before layout measures the rendered plate. */
const DEFAULT_COMPACT_PLATE_HEIGHT = 54;

/** What each tab shows. */
const TAB_CONTENT: Record<SheetTab, ComponentType<{ sheet: CharacterSheet }>> = {
    play: PlayTab,
    stats: StatsTab,
    spells: SpellsTab,
    gear: GearTab,
    character: CharacterTab,
};

/**
 * Returns a sheet tab name from a URL parameter, falling back to `play`.
 *
 * @param value - The raw `tab` search parameter from the route.
 */
export function parseSheetTab(value: string | string[] | undefined): SheetTab {
    const candidate = Array.isArray(value) ? value[0] : value;
    return SHEET_TABS.find(({ key }) => key === candidate)?.key ?? 'play';
}

type CharacterSheetScreenProps = {
    id: string;
    initialTab?: SheetTab;
};

/**
 * One character's sheet. Shows the tall or compact header plate attached to the tab bar above a
 * scrollable body with any rules warnings and the active tab panel. A sheet that has loaded stays
 * on screen when refreshing it fails, so a player doesn't lose it in the middle of a session.
 *
 * @param props.id - The character's id from the URL, which may not be a real one.
 * @param props.initialTab - The tab to show when the sheet opens. Defaults to `play`.
 */
export function CharacterSheetScreen({ id, initialTab = 'play' }: CharacterSheetScreenProps) {
    // Another character or tab link starts afresh: on its first tab, scrolled to the top, with the
    // tall plate. Resizing the window or refreshing the same sheet keeps all of that.
    return <SheetView key={`${id}:${initialTab}`} id={id} initialTab={initialTab} />;
}

/**
 * The sheet for one character and starting tab. `CharacterSheetScreen` remounts it when either
 * changes, so its state only ever belongs to one of each.
 *
 * @param props.id - The character's id from the URL.
 * @param props.initialTab - The tab selected when it mounts.
 */
function SheetView({ id, initialTab }: Required<CharacterSheetScreenProps>) {
    const { data, error, refetch } = useCharacterSheet(id);
    const breakpoint = useBreakpoint();
    const wide = breakpoint !== 'phone';
    const [tab, setTab] = useState(initialTab);
    const [compact, setCompact] = useState(false);
    const [headerHeight, setHeaderHeight] = useState(0);
    const scrollRef = useRef<ScrollViewInstance>(null);
    const bodyRef = useRef<ViewInstance>(null);
    const plateRef = useRef<ViewInstance>(null);
    // The plate control that had web focus as the plates swapped, so focus can follow it.
    const focusBeforeSwap = useRef<Element | null>(null);
    const plateHeights = useRef({
        tall: DEFAULT_TALL_PLATE_HEIGHT,
        compact: DEFAULT_COMPACT_PLATE_HEIGHT,
    });
    const scrollMetrics = useRef({ layoutHeight: 0, contentHeight: 0 });

    const includeSpells = data ? hasSpellsTab(data) : false;
    // A refresh that drops the last spell moves Spells to Play, which stays selected if spells
    // come back. So does a Spells link for a character without spells.
    if (data && !includeSpells && tab === 'spells') setTab('play');

    useEffect(() => {
        const previous = focusBeforeSwap.current;
        focusBeforeSwap.current = null;
        if (!previous) return;

        const control = previous.getAttribute(PLATE_CONTROL_ATTRIBUTE);
        const plate = plateRef.current as unknown as Element | null;
        const twin = control
            ? plate?.querySelector(`[${PLATE_CONTROL_ATTRIBUTE}="${control}"]`)
            : null;
        // A control only the tall plate has, such as Rest, leaves focus in the sheet instead of
        // dropping it to the top of the page.
        focusWithoutScroll(twin ?? bodyRef.current);
    }, [compact]);

    const retry = () => {
        // The spinner replaces Try again, and on the web a focused button that goes drops focus to
        // the top of the page. The space around both stays, so it takes focus instead.
        if (Platform.OS === 'web') bodyRef.current?.focus();
        void refetch();
    };

    const selectTab = (next: SheetTab) => {
        setTab(next);
        setCompact(false);
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    };

    const snapPlate = (next: boolean) => {
        const active = Platform.OS === 'web' ? globalThis.document?.activeElement : null;
        const plate = plateRef.current as unknown as Element | null;
        // Only focus on the plate needs a new home. Focus elsewhere, even on a Spells tab that a
        // refresh removes in the same render, belongs to whoever owns it.
        focusBeforeSwap.current = active && plate?.contains(active) ? active : null;
        setCompact(next);
    };

    const handlePlateLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
        if (layout.height <= 0) return;
        if (compact) plateHeights.current.compact = layout.height;
        else plateHeights.current.tall = layout.height;
    };

    const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        const next = nextCompactState({
            compact,
            scrollY: nativeEvent.contentOffset.y,
            contentHeight: nativeEvent.contentSize?.height ?? scrollMetrics.current.contentHeight,
            layoutHeight:
                nativeEvent.layoutMeasurement?.height ?? scrollMetrics.current.layoutHeight,
            tallHeight: plateHeights.current.tall,
            compactHeight: plateHeights.current.compact,
        });
        if (next !== compact) snapPlate(next);
    };

    // After a snap or resize, use the actual space left to scroll. The measured plate
    // height can differ from the estimate used before the first collapse.
    const checkCompactLayout = () => {
        const { contentHeight, layoutHeight } = scrollMetrics.current;
        if (
            compact &&
            contentHeight > 0 &&
            layoutHeight > 0 &&
            contentHeight - layoutHeight <= EXPAND_SCROLL_Y
        ) {
            snapPlate(false);
        }
    };

    const handleScrollLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
        scrollMetrics.current.layoutHeight = layout.height;
        checkCompactLayout();
    };

    const handleContentSizeChange = (_width: number, height: number) => {
        scrollMetrics.current.contentHeight = height;
        checkCompactLayout();
    };

    // On Android a sticky header can keep its old touch bounds after scrollTo(0), so a
    // finger moving even slightly cancels the next tab press. Keep it out of that transform.
    const separateHeader = Platform.OS === 'android';
    const TabContent = TAB_CONTENT[tab];
    const header = (
        <View
            testID="sheet-header"
            onLayout={({ nativeEvent }) => setHeaderHeight(nativeEvent.layout.height)}
            style={[
                styles.header,
                separateHeader && styles.overlay,
                data && wide && styles.centeredColumn,
            ]}
        >
            {data ? (
                <>
                    <View ref={plateRef} testID="sheet-plate-slot" onLayout={handlePlateLayout}>
                        {compact ? (
                            <CompactSheetPlate sheet={data} testID="sheet-plate-compact" />
                        ) : (
                            <SheetPlate sheet={data} testID="sheet-plate-tall" />
                        )}
                    </View>
                    <SheetTabs activeTab={tab} onSelect={selectTab} includeSpells={includeSpells} />
                </>
            ) : (
                <Plate title="Character" />
            )}
        </View>
    );

    return (
        <Paper>
            <SafeAreaView
                edges={['top', 'left', 'right']}
                mode={separateHeader ? 'margin' : 'padding'}
                style={styles.safeArea}
            >
                {separateHeader && header}
                <ScrollView
                    ref={scrollRef}
                    testID="sheet-scroll"
                    style={[styles.scroll, Platform.OS === 'web' && webScrollStyle(headerHeight)]}
                    contentContainerStyle={[
                        styles.grow,
                        separateHeader && { paddingTop: headerHeight },
                    ]}
                    keyboardShouldPersistTaps="handled"
                    stickyHeaderIndices={separateHeader ? undefined : [0]}
                    onScroll={data ? handleScroll : undefined}
                    scrollEventThrottle={16}
                    onLayout={handleScrollLayout}
                    onContentSizeChange={handleContentSizeChange}
                >
                    {!separateHeader && header}
                    <View
                        ref={bodyRef}
                        testID="sheet-body"
                        tabIndex={-1}
                        style={[
                            styles.body,
                            styles.grow,
                            wide && (data ? styles.centeredColumn : styles.wideMessage),
                            !data && breakpoint === 'desktop' && styles.desktopMessage,
                        ]}
                    >
                        {data ? (
                            <>
                                {data.warnings.map((warning, index) => (
                                    <WarningStrip
                                        key={`${warning.code}:${warning.target_id ?? ''}:${index}`}
                                        lead={warning.lead}
                                        detail={warning.detail}
                                        action={warningAction(warning.code)}
                                    />
                                ))}
                                <View
                                    role="tabpanel"
                                    aria-label={SHEET_TABS.find(({ key }) => key === tab)?.label}
                                    style={styles.panel}
                                >
                                    <TabContent sheet={data} />
                                </View>
                            </>
                        ) : (
                            <CardScaleProvider wide={wide}>
                                <MissingSheet error={error} onRetry={retry} />
                            </CardScaleProvider>
                        )}
                    </View>
                    {/* Lets the end of the page scroll clear of the system navigation bar. */}
                    <SafeAreaView testID="sheet-bottom-inset" edges={['bottom']} />
                </ScrollView>
            </SafeAreaView>
        </Paper>
    );
}

/** Whether a character has spell access and should show the Spells tab. */
function hasSpellsTab(sheet: CharacterSheet): boolean {
    return sheet.spellcasting.length > 0 || sheet.spells.length > 0;
}

/** Focuses a web element without the browser scrolling the sheet to it. */
function focusWithoutScroll(element: unknown) {
    (element as { focus?: (options: { preventScroll: boolean }) => void } | null)?.focus?.({
        preventScroll: true,
    });
}

/** Picks the action label for a warning code, or leaves it out when the code has no action. */
function warningAction(code: SheetWarning['code']): string | undefined {
    if (code === 'resource_over_maximum') return 'Fix';
    if (code === 'unresolved_reference') return 'Open';
    return undefined;
}

type CompactStateInput = {
    compact: boolean;
    scrollY: number;
    contentHeight: number;
    layoutHeight: number;
    tallHeight: number;
    compactHeight: number;
};

/**
 * Decides whether the header should be compact for a scroll position. Skips collapsing when
 * shrinking the header would let the whole body fit on screen and clamp scroll back to the top.
 */
function nextCompactState({
    compact,
    scrollY,
    contentHeight,
    layoutHeight,
    tallHeight,
    compactHeight,
}: CompactStateInput): boolean {
    if (compact) return scrollY > EXPAND_SCROLL_Y;
    if (scrollY < COLLAPSE_SCROLL_Y) return false;

    if (contentHeight > 0 && layoutHeight > 0) {
        const headerShrink = Math.max(0, tallHeight - compactHeight);
        const maxScrollWhenCompact = contentHeight - headerShrink - layoutHeight;
        if (maxScrollWhenCompact <= EXPAND_SCROLL_Y) return false;
    }

    return true;
}

type MissingSheetProps = {
    error: Error | null;
    onRetry: () => void;
};

/**
 * What stands in for a sheet that hasn't arrived.
 *
 * @param props.error - Why it can't arrive, or null while it loads.
 * @param props.onRetry - Repeats the request, for the Try again button.
 */
function MissingSheet({ error, onRetry }: MissingSheetProps) {
    if (!error) return <Loading status="Loading character…" />;

    if (error instanceof MissingConfigError) {
        return <MisconfiguredNotice variable={error.variable} />;
    }

    const status = error instanceof ApiError ? error.status : null;
    if (status === 401) return <SignedOutNotice />;
    if (status === 404) return <NotFoundNotice />;

    return <FailedNotice title="Couldn't load this character" onRetry={onRetry} />;
}

/**
 * The notice for a 404. The API answers the same way whether the character never existed, was
 * deleted or is someone else's, so the copy names every case and confirms none.
 */
function NotFoundNotice() {
    return (
        <Notice title="Character not found">
            <MessageBody>
                The link may be wrong, or the character may have been deleted or belong to another
                account.
            </MessageBody>
            <Link href="/" dismissTo asChild>
                <SecondaryButton
                    label="Back to characters"
                    size="medium"
                    role="link"
                    style={styles.backToCharacters}
                />
            </Link>
        </Notice>
    );
}

/** Room under the header for its 5-point shadow and a focus outline, in points. */
const HEADER_CLEARANCE = 12;

/**
 * Scrolling fixes for browsers, which React Native's types don't know.
 *
 * Scroll anchoring adjusts scrollTop by the sticky header's height delta when it snaps between tall
 * and compact, which pulls scrollTop back to 0 and bounces the header open again. The padding makes
 * a browser scroll a control that takes keyboard focus out from behind the header.
 *
 * @param headerHeight - The height of the sticky header as it is now, in points.
 */
function webScrollStyle(headerHeight: number): ViewStyle {
    return {
        overflowAnchor: 'none',
        scrollPaddingTop: headerHeight + HEADER_CLEARANCE,
    } as ViewStyle;
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    header: {
        width: '100%',
        // Keeps the plate or tab bar's 5-point drop shadow over the top of the scrollable body.
        zIndex: 1,
    },
    // Moving the ScrollView under a dragging finger reverses the drag when the plate
    // shrinks. Overlay it instead and reserve the same height in the scroll content.
    overlay: {
        position: 'absolute',
    },
    scroll: {
        flex: 1,
    },
    centeredColumn: {
        maxWidth: PHONE_COLUMN_WIDTH,
        alignSelf: 'center',
    },
    // Lets the loading spinner center itself in the space the sheet will fill.
    grow: {
        flexGrow: 1,
    },
    body: {
        width: '100%',
        paddingTop: 17,
        paddingHorizontal: 12,
        paddingBottom: 16,
        gap: 13,
        // It only takes focus from Try again, so a ring around it would mean nothing. The browser's
        // own ring has the style auto, which ignores the width.
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    // A message in place of the sheet, as wide as the contents of the plate above it.
    wideMessage: {
        maxWidth: SHEET_MAX_WIDTH,
        alignSelf: 'center',
        paddingHorizontal: 28,
    },
    desktopMessage: {
        paddingHorizontal: 34,
    },
    panel: {
        gap: 13,
    },
    backToCharacters: {
        alignSelf: 'flex-start',
        marginTop: 14,
    },
});
