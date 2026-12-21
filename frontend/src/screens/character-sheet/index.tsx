import { Link } from 'expo-router';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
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
import { SheetPlate } from '@/components/sheet-plate/sheet-plate';
import { SheetTabs, type SheetTab } from '@/components/sheet-tabs';
import { WarningStrip } from '@/components/warning-strip';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useCharacterSheet } from '@/hooks/use-character-sheet';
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

/** Width of the centered phone column on screens wider than a phone, until milestone 2. */
const PHONE_COLUMN_WIDTH = 390;

/** Scroll offset in points where the tall header snaps to the compact header. */
const COLLAPSE_SCROLL_Y = 56;

/** Scroll offset in points at or below which the compact header expands back to tall. */
const EXPAND_SCROLL_Y = 16;

/** Fallback tall plate height in points before layout measures the rendered plate. */
const DEFAULT_TALL_PLATE_HEIGHT = 246;

/** Fallback compact plate height in points before layout measures the rendered plate. */
const DEFAULT_COMPACT_PLATE_HEIGHT = 54;

/** Accessible names for each sheet tab panel. */
const TAB_LABELS: Record<SheetTab, string> = {
    play: 'Play',
    stats: 'Stats',
    spells: 'Spells',
    gear: 'Gear',
    character: 'Character',
};

type CharacterSheetScreenProps = {
    id: string;
    initialTab?: SheetTab;
    renderTab?: (tab: SheetTab, sheet: CharacterSheet) => ReactNode;
};

/**
 * Returns a sheet tab name from a URL parameter, falling back to `play`.
 *
 * @param value - The raw `tab` search parameter from the route.
 */
export function parseSheetTab(value: string | string[] | undefined): SheetTab {
    const candidate = Array.isArray(value) ? value[0] : value;
    if (candidate && Object.hasOwn(TAB_LABELS, candidate)) return candidate as SheetTab;
    return 'play';
}

/** What each tab shows. */
const TAB_CONTENT: Record<SheetTab, ComponentType<{ sheet: CharacterSheet }>> = {
    play: PlayTab,
    stats: StatsTab,
    spells: SpellsTab,
    gear: GearTab,
    character: CharacterTab,
};

function renderTabContent(tab: SheetTab, sheet: CharacterSheet): ReactNode {
    const Content = TAB_CONTENT[tab];
    return <Content sheet={sheet} />;
}

/**
 * One character's sheet. Shows the tall or compact header plate attached to the tab bar above a
 * scrollable body with any rules warnings and the active tab panel. A sheet that has loaded stays
 * on screen when refreshing it fails, so a player doesn't lose it in the middle of a session.
 *
 * @param props.id - The character's id from the URL, which may not be a real one.
 * @param props.initialTab - The tab to show when the sheet opens. Defaults to `play`.
 * @param props.renderTab - Renders the active tab's content. Defaults to `TAB_CONTENT`, and tests of
 *   the shell replace it.
 */
export function CharacterSheetScreen({
    id,
    initialTab = 'play',
    renderTab = renderTabContent,
}: CharacterSheetScreenProps) {
    const { data, error, refetch } = useCharacterSheet(id);
    const wide = useBreakpoint() !== 'phone';
    const [shellState, setShellState] = useState<{
        id: string;
        initialTab: SheetTab;
        tab: SheetTab;
        compact: boolean;
    }>({ id, initialTab, tab: initialTab, compact: false });

    if (shellState.id !== id || shellState.initialTab !== initialTab) {
        setShellState({ id, initialTab, tab: initialTab, compact: false });
    }

    const includeSpells = data ? hasSpellsTab(data) : false;
    if (
        data &&
        !includeSpells &&
        shellState.id === id &&
        shellState.initialTab === initialTab &&
        shellState.tab === 'spells'
    ) {
        setShellState({ id, initialTab, tab: 'play', compact: shellState.compact });
    }

    const [headerHeight, setHeaderHeight] = useState(0);
    const scrollRef = useRef<ScrollViewInstance>(null);
    const bodyRef = useRef<ViewInstance>(null);
    const plateRef = useRef<ViewInstance>(null);
    const tabsRef = useRef<ViewInstance>(null);
    const pendingPlateFocus = useRef<string | null>(null);
    const focusedTab = useRef<{ testId: string | null; element: WebFocusTarget | null } | null>(
        null,
    );
    const previousId = useRef(id);
    const plateHeights = useRef({
        tall: DEFAULT_TALL_PLATE_HEIGHT,
        compact: DEFAULT_COMPACT_PLATE_HEIGHT,
    });
    const scrollMetrics = useRef({ layoutHeight: 0, contentHeight: 0 });

    const hasData = Boolean(data);
    const tabForId =
        shellState.id === id && shellState.initialTab === initialTab ? shellState.tab : initialTab;
    const compact =
        shellState.id === id && shellState.initialTab === initialTab ? shellState.compact : false;
    const effectiveTab: SheetTab = !includeSpells && tabForId === 'spells' ? 'play' : tabForId;

    useEffect(() => {
        if (previousId.current === id) return;
        previousId.current = id;
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [id]);

    useEffect(() => {
        if (Platform.OS !== 'web' || !hasData) return;

        const tabsEl = tabsRef.current as unknown as WebFocusContainer | null;
        const onTabsFocusIn = (event: WebFocusEvent) => {
            focusedTab.current = {
                testId: tabTestId(event.target),
                element: event.target ?? null,
            };
        };
        const onTabsFocusOut = (event: WebFocusEvent) => {
            if (event.relatedTarget && !tabsEl?.contains?.(event.relatedTarget)) {
                focusedTab.current = null;
                return;
            }
            if (!event.relatedTarget && event.target) {
                const blurred = event.target;
                // Chromium fires focusout with relatedTarget=null while a removed tab is still
                // connected; defer the clear so a detached tab keeps its pending recovery while an
                // intentional blur onto empty paper still clears it.
                queueMicrotask(() => {
                    if (focusedTab.current?.element === blurred && blurred.isConnected !== false) {
                        focusedTab.current = null;
                    }
                });
            }
        };

        tabsEl?.addEventListener?.('focusin', onTabsFocusIn);
        tabsEl?.addEventListener?.('focusout', onTabsFocusOut);

        return () => {
            tabsEl?.removeEventListener?.('focusin', onTabsFocusIn);
            tabsEl?.removeEventListener?.('focusout', onTabsFocusOut);
        };
    }, [hasData]);

    useEffect(() => {
        if (Platform.OS !== 'web' || pendingPlateFocus.current === null) return;

        const selector = pendingPlateFocus.current;
        pendingPlateFocus.current = null;
        const plateEl = plateRef.current as unknown as WebFocusContainer | null;
        const match = selector ? plateEl?.querySelector?.(selector) : null;
        if (match?.focus) {
            focusWithoutScroll(match);
        } else {
            focusWithoutScroll(bodyRef.current as unknown as WebFocusable | null);
        }
    }, [compact]);

    useEffect(() => {
        if (
            Platform.OS !== 'web' ||
            includeSpells ||
            focusedTab.current?.testId !== 'sheet-tab-spells' ||
            !isWebFocusLostToBody()
        ) {
            return;
        }

        const tabsEl = tabsRef.current as unknown as WebFocusContainer | null;
        const playTab = tabsEl?.querySelector?.('[data-testid="sheet-tab-play"]');
        if (playTab?.focus) {
            focusedTab.current = { testId: 'sheet-tab-play', element: playTab };
            focusWithoutScroll(playTab);
        } else {
            focusedTab.current = null;
            focusWithoutScroll(bodyRef.current as unknown as WebFocusable | null);
        }
    }, [includeSpells]);

    const retry = () => {
        // The spinner replaces Try again, and on the web a focused button that goes drops focus to
        // the top of the page. The space around both stays, so it takes focus instead.
        if (Platform.OS === 'web') bodyRef.current?.focus();
        void refetch();
    };

    const selectTab = (tab: SheetTab) => {
        setShellState({ id, initialTab, tab, compact: false });
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    };

    const setCompact = (next: boolean) => {
        if (Platform.OS === 'web' && next !== compact && typeof document !== 'undefined') {
            const plateEl = plateRef.current as unknown as WebFocusContainer | null;
            const active = document.activeElement;
            if (active && plateEl?.contains?.(active)) {
                pendingPlateFocus.current = plateControlSelector(
                    active as unknown as WebFocusTarget,
                );
            }
        }
        setShellState({ id, initialTab, tab: effectiveTab, compact: next });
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
        if (next !== compact) setCompact(next);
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
            setCompact(false);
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
    const header = (
        <View
            testID="sheet-header"
            onLayout={({ nativeEvent }) => setHeaderHeight(nativeEvent.layout.height)}
            style={[styles.header, separateHeader && styles.overlay, wide && styles.centeredColumn]}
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
                    <View ref={tabsRef} testID="sheet-tabs-slot">
                        <SheetTabs
                            activeTab={effectiveTab}
                            onSelect={selectTab}
                            includeSpells={includeSpells}
                        />
                    </View>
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
                        style={[styles.body, styles.grow, wide && styles.centeredColumn]}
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
                                    aria-label={TAB_LABELS[effectiveTab]}
                                    style={styles.panel}
                                >
                                    {renderTab(effectiveTab, data)}
                                </View>
                            </>
                        ) : (
                            <MissingSheet error={error} onRetry={retry} />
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

type WebFocusable = {
    focus?: (options?: { preventScroll?: boolean }) => void;
};

type WebFocusTarget = WebFocusable & {
    isConnected?: boolean;
    textContent?: string | null;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => WebFocusTarget | null;
};

type WebFocusEvent = {
    target?: WebFocusTarget | null;
    relatedTarget?: unknown;
};

type WebFocusContainer = {
    contains?: (node: unknown) => boolean;
    addEventListener?: (type: string, listener: (event: WebFocusEvent) => void) => void;
    removeEventListener?: (type: string, listener: (event: WebFocusEvent) => void) => void;
    querySelector?: (selector: string) => WebFocusTarget | null;
};

/**
 * Matches the hit-point button on either plate: CompactHpButton carries an `aria-label` containing
 * `"hit point"`, while VitalsCutout takes its name from visible text and is the only dialog button
 * on the tall plate without an `aria-label`.
 */
const HP_CONTROL_SELECTOR =
    '[aria-label*="hit point"], [role="button"][aria-haspopup="dialog"]:not([aria-label])';

/** Focuses a web element without jumping the scroll container's offset. */
function focusWithoutScroll(element: WebFocusable | null | undefined) {
    element?.focus?.({ preventScroll: true });
}

/**
 * Picks the CSS selector that finds the matching control after swapping between the tall and
 * compact plates, or `''` when the control only exists on one plate and focus should move to the
 * sheet body instead of dropping to `document.body`.
 */
function plateControlSelector(target: WebFocusTarget | null | undefined): string {
    const label = target?.getAttribute?.('aria-label') ?? '';
    if (label === 'Back to characters') return '[aria-label="Back to characters"]';
    if (label.includes('armor class')) return '[aria-label*="armor class"]';
    if (label.toLowerCase().includes('hit point')) return HP_CONTROL_SELECTOR;
    if (!label && (target?.textContent ?? '').toLowerCase().includes('hit point')) {
        return HP_CONTROL_SELECTOR;
    }
    if (label.startsWith('Concentrating')) return '[aria-label^="Concentrating"]';
    if (label.endsWith(', open status')) return '[aria-label$=", open status"]';
    return '';
}

/** Reads the `data-testid` of the focused tab button, if any. */
function tabTestId(target: WebFocusTarget | null | undefined): string | null {
    const tab = target?.closest?.('[role="tab"]') ?? target;
    return tab?.getAttribute?.('data-testid') ?? null;
}

/** Whether web focus fell out to `document.body` (or nothing) after an element unmounted. */
function isWebFocusLostToBody(): boolean {
    if (typeof document === 'undefined') return false;
    return document.activeElement === null || document.activeElement === document.body;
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
    panel: {
        gap: 13,
    },
    backToCharacters: {
        alignSelf: 'flex-start',
        marginTop: 14,
    },
});
