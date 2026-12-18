import { Link } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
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

import { Plate } from './plate';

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
    renderTab?: (tab: SheetTab, sheet: CharacterSheet) => ReactNode;
};

/** Default tab renderer until steps F5 to F9 fill in each tab's blocks. */
function emptyTab(): ReactNode {
    return null;
}

/**
 * One character's sheet. Shows the tall or compact header plate attached to the tab bar above a
 * scrollable body with any rules warnings and the active tab panel. A sheet that has loaded stays
 * on screen when refreshing it fails, so a player doesn't lose it in the middle of a session.
 *
 * @param props.id - The character's id from the URL, which may not be a real one.
 * @param props.renderTab - Renders the active tab's content. Defaults to empty until F5 to F9 fill
 *   each tab in.
 */
export function CharacterSheetScreen({ id, renderTab = emptyTab }: CharacterSheetScreenProps) {
    const { data, error, refetch } = useCharacterSheet(id);
    const wide = useBreakpoint() !== 'phone';
    const [shellState, setShellState] = useState<{
        id: string;
        tab: SheetTab;
        compact: boolean;
    }>({ id, tab: 'play', compact: false });

    if (shellState.id !== id) {
        setShellState({ id, tab: 'play', compact: false });
    }

    const includeSpells = data ? hasSpellsTab(data) : false;
    if (data && !includeSpells && shellState.id === id && shellState.tab === 'spells') {
        setShellState({ id, tab: 'play', compact: shellState.compact });
    }

    const scrollRef = useRef<ScrollViewInstance>(null);
    const bodyRef = useRef<ViewInstance>(null);
    const plateRef = useRef<ViewInstance>(null);
    const tabsRef = useRef<ViewInstance>(null);
    const plateFocusSelector = useRef<string | null>(null);
    const focusedTabTestId = useRef<string | null>(null);
    const previousId = useRef(id);
    const plateHeights = useRef({
        tall: DEFAULT_TALL_PLATE_HEIGHT,
        compact: DEFAULT_COMPACT_PLATE_HEIGHT,
    });
    const scrollMetrics = useRef({ layoutHeight: 0, contentHeight: 0 });

    const hasData = Boolean(data);
    const tabForId = shellState.id === id ? shellState.tab : 'play';
    const compact = shellState.id === id ? shellState.compact : false;
    const effectiveTab: SheetTab = !includeSpells && tabForId === 'spells' ? 'play' : tabForId;

    useEffect(() => {
        if (previousId.current === id) return;
        previousId.current = id;
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [id]);

    useEffect(() => {
        if (Platform.OS !== 'web' || !hasData) return;

        const plateEl = plateRef.current as unknown as WebFocusContainer | null;
        const tabsEl = tabsRef.current as unknown as WebFocusContainer | null;

        const onPlateFocusIn = (event: WebFocusEvent) => {
            plateFocusSelector.current = plateControlSelector(event.target);
        };
        const onPlateFocusOut = (event: WebFocusEvent) => {
            if (event.target?.isConnected === false) return;
            if (!plateEl?.contains?.(event.relatedTarget ?? null)) {
                plateFocusSelector.current = null;
            }
        };
        const onTabsFocusIn = (event: WebFocusEvent) => {
            focusedTabTestId.current = tabTestId(event.target);
        };
        const onTabsFocusOut = (event: WebFocusEvent) => {
            if (event.target?.isConnected === false) return;
            if (!tabsEl?.contains?.(event.relatedTarget ?? null)) {
                focusedTabTestId.current = null;
            }
        };

        plateEl?.addEventListener?.('focusin', onPlateFocusIn);
        plateEl?.addEventListener?.('focusout', onPlateFocusOut);
        tabsEl?.addEventListener?.('focusin', onTabsFocusIn);
        tabsEl?.addEventListener?.('focusout', onTabsFocusOut);

        return () => {
            plateEl?.removeEventListener?.('focusin', onPlateFocusIn);
            plateEl?.removeEventListener?.('focusout', onPlateFocusOut);
            tabsEl?.removeEventListener?.('focusin', onTabsFocusIn);
            tabsEl?.removeEventListener?.('focusout', onTabsFocusOut);
        };
    }, [hasData]);

    useEffect(() => {
        if (
            Platform.OS !== 'web' ||
            plateFocusSelector.current === null ||
            !isWebFocusLostToBody()
        ) {
            return;
        }

        const selector = plateFocusSelector.current;
        const plateEl = plateRef.current as unknown as WebFocusContainer | null;
        const match = selector ? plateEl?.querySelector?.(selector) : null;
        if (match?.focus) {
            match.focus();
        } else {
            plateFocusSelector.current = null;
            bodyRef.current?.focus();
        }
    }, [compact]);

    useEffect(() => {
        if (
            Platform.OS !== 'web' ||
            includeSpells ||
            focusedTabTestId.current !== 'sheet-tab-spells' ||
            !isWebFocusLostToBody()
        ) {
            return;
        }

        const tabsEl = tabsRef.current as unknown as WebFocusContainer | null;
        const playTab = tabsEl?.querySelector?.('[data-testid="sheet-tab-play"]');
        if (playTab?.focus) {
            focusedTabTestId.current = 'sheet-tab-play';
            playTab.focus();
        } else {
            focusedTabTestId.current = null;
            bodyRef.current?.focus();
        }
    }, [includeSpells]);

    const retry = () => {
        // The spinner replaces Try again, and on the web a focused button that goes drops focus to
        // the top of the page. The space around both stays, so it takes focus instead.
        if (Platform.OS === 'web') bodyRef.current?.focus();
        void refetch();
    };

    const selectTab = (tab: SheetTab) => {
        setShellState({ id, tab, compact: false });
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    };

    const setCompact = (next: boolean) => {
        setShellState({ id, tab: effectiveTab, compact: next });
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

    const handleScrollLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
        scrollMetrics.current.layoutHeight = layout.height;
        if (
            compact &&
            scrollMetrics.current.contentHeight > 0 &&
            scrollMetrics.current.contentHeight <= layout.height
        ) {
            setCompact(false);
        }
    };

    const handleContentSizeChange = (_width: number, height: number) => {
        scrollMetrics.current.contentHeight = height;
        if (
            compact &&
            scrollMetrics.current.layoutHeight > 0 &&
            height <= scrollMetrics.current.layoutHeight
        ) {
            setCompact(false);
        }
    };

    return (
        <Paper>
            <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
                <ScrollView
                    ref={scrollRef}
                    testID="sheet-scroll"
                    style={[styles.scroll, Platform.OS === 'web' && WEB_SCROLL_STYLE]}
                    contentContainerStyle={styles.grow}
                    stickyHeaderIndices={[0]}
                    onScroll={data ? handleScroll : undefined}
                    scrollEventThrottle={16}
                    onLayout={handleScrollLayout}
                    onContentSizeChange={handleContentSizeChange}
                >
                    <View
                        testID="sheet-header"
                        style={[styles.header, wide && styles.centeredColumn]}
                    >
                        {data ? (
                            <>
                                <View
                                    ref={plateRef}
                                    testID="sheet-plate-slot"
                                    onLayout={handlePlateLayout}
                                >
                                    {compact ? (
                                        <CompactSheetPlate
                                            sheet={data}
                                            testID="sheet-plate-compact"
                                        />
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
                </ScrollView>
            </SafeAreaView>
        </Paper>
    );
}

/** Whether a character has spell access and should show the Spells tab. */
function hasSpellsTab(sheet: CharacterSheet): boolean {
    return sheet.spellcasting.length > 0 || sheet.spells.length > 0;
}

type WebFocusTarget = {
    isConnected?: boolean;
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
    querySelector?: (selector: string) => { focus?: () => void } | null;
};

/**
 * Picks the CSS selector that finds the matching control after swapping between the tall and
 * compact plates, or `''` when the control only exists on one plate and focus should move to the
 * sheet body instead of dropping to `document.body`.
 */
function plateControlSelector(target: WebFocusTarget | null | undefined): string {
    const label = target?.getAttribute?.('aria-label') ?? '';
    if (label === 'Back to characters') return '[aria-label="Back to characters"]';
    if (label.includes('armor class')) return '[aria-label*="armor class"]';
    if (label.includes('hit point')) return '[aria-label*="hit point"]';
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
        const maxScrollWhenCompact = contentHeight - (layoutHeight + headerShrink);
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

/**
 * Browser scroll anchoring adjusts scrollTop by the sticky header's height delta when it snaps
 * between tall and compact, which pulls scrollTop back to 0 and bounces the header open again.
 */
const WEB_SCROLL_STYLE = { overflowAnchor: 'none' } as unknown as ViewStyle;

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    header: {
        width: '100%',
        // Keeps the plate or tab bar's 5-point drop shadow over the top of the scrollable body.
        zIndex: 1,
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
