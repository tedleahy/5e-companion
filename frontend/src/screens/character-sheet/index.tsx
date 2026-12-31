import { Link } from 'expo-router';
import { useEffect, useId, useRef, useState } from 'react';
import {
    Keyboard,
    Platform,
    ScrollView,
    StyleSheet,
    useWindowDimensions,
    View,
    type KeyboardMetrics,
    type LayoutChangeEvent,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewInstance,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError, MissingConfigError } from '@/api/client';
import { SecondaryButton } from '@/components/buttons';
import { FocusKeeper } from '@/components/focus-keeper';
import { Paper } from '@/components/paper';
import { SurfaceContext } from '@/components/sheet-containers/surface-context';
import { CompactSheetPlate } from '@/components/sheet-plate/compact-sheet-plate';
import { SHEET_MAX_WIDTH } from '@/components/sheet-plate/plate-frame';
import { findPlateTwin } from '@/components/sheet-plate/plate-control';
import { SheetPlate } from '@/components/sheet-plate/sheet-plate';
import { WideSheetPlate } from '@/components/sheet-plate/wide-sheet-plate';
import {
    hasSpellAccess,
    selectedSheetTab,
    SHEET_TABS,
    SheetTabs,
    type SheetTab,
} from '@/components/sheet-tabs';
import { findWarningTwin } from '@/components/warning-strip';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useCharacterSheet } from '@/hooks/use-character-sheet';
import { useSidePadding } from '@/hooks/use-side-padding';
import { CardScaleProvider } from '@/screens/characters/card-scale';
import {
    FailedNotice,
    Loading,
    MessageBody,
    MisconfiguredNotice,
    Notice,
    SignedOutNotice,
} from '@/screens/characters/list-messages';

import {
    columnRowStyle,
    FOCUS_CLEARANCE,
    SheetColumns,
    sheetBodyStyle,
    usePanelSpan,
} from './columns';
import { useFocusInView } from './focus-in-view';
import { usePhonePlate } from './phone-plate';
import { Plate } from './plate';
import { useSectionScroll, type ScrollPositions } from './section-scroll';
import { SHEET_SURFACES, type SurfaceContent } from './surfaces';
import { useSurface } from './surfaces/use-surface';
import { Warnings } from './warnings';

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
    surfaces?: SurfaceContent;
};

/**
 * One character's sheet. A phone shows the tall or compact header plate attached to the tab bar,
 * above a scrollable body with any rules warnings and the active tab panel. Wider windows pin the
 * wide plate and the strip above columns that scroll on their own. A sheet that has loaded stays on
 * screen when refreshing it fails, so a player doesn't lose it in the middle of a session.
 *
 * @param props.id - The character's id from the URL, which may not be a real one.
 * @param props.initialTab - The tab to show when the sheet opens. Defaults to `play`. A layout
 *   without that tab opens on its own first choice.
 * @param props.surfaces - What the sheet's controls open. The component library has stand-ins.
 */
export function CharacterSheetScreen({
    id,
    initialTab = 'play',
    surfaces = SHEET_SURFACES,
}: CharacterSheetScreenProps) {
    // Another character or tab link starts afresh: on its first tab, scrolled to the top, with the
    // tall plate. Resizing the window or refreshing the same sheet keeps all of that.
    return (
        <SheetView
            key={`${id}:${initialTab}`}
            id={id}
            initialTab={initialTab}
            surfaces={surfaces}
        />
    );
}

/**
 * The sheet for one character and starting tab. `CharacterSheetScreen` remounts it when either
 * changes, so its state only ever belongs to one of each.
 *
 * @param props.id - The character's id from the URL.
 * @param props.initialTab - The tab asked for when it mounts.
 * @param props.surfaces - What its controls open.
 */
function SheetView({ id, initialTab, surfaces }: Required<CharacterSheetScreenProps>) {
    const { data, error, refetch } = useCharacterSheet(id);
    const breakpoint = useBreakpoint();
    const wide = breakpoint !== 'phone';
    const sidePadding = useSidePadding();
    const keyboardSpace = useKeyboardSpace();
    // Every sheet that isn't asked for anything else asks for Play, which a wide one always shows. So
    // Play isn't a choice until the sheet opens, and what opens beside it is.
    const [requested, setRequested] = useState<SheetTab | undefined>(
        initialTab === 'play' ? undefined : initialTab,
    );
    const panelId = useId();
    const [headerHeight, setHeaderHeight] = useState(0);
    const [plateHeight, setPlateHeight] = useState(0);
    const bodyRef = useRef<ViewInstance>(null);
    const scrollRef = useRef<ScrollViewInstance>(null);
    const headerRef = useRef<ViewInstance>(null);
    const plateRef = useRef<ViewInstance>(null);
    const positionsRef: ScrollPositions = useRef({});

    const columns = data !== undefined && wide;
    const hasSpells = data ? hasSpellAccess(data) : false;
    const tab = selectedSheetTab({ layout: breakpoint, hasSpells, requested });
    const scroll = useSectionScroll({
        scrollRef,
        positionsRef,
        section: tab,
        active: data !== undefined && !wide,
    });
    const phonePlate = usePhonePlate({ wide, plateRef });
    useFocusInView({
        bodyRef,
        headerRef,
        plateHeights: phonePlate.plateHeights,
        minCompactScroll: phonePlate.minCompactScroll,
    });
    const { opened, open, close, openerRef, returnFocusTo } = useSurface({
        sheet: data,
        content: surfaces,
        bodyRef,
    });
    const panelSpan = usePanelSpan();
    const isCovered = opened !== null && wide;
    // On desktop the panel takes over the tabs' end of the strip. On a tablet they stay in reach.
    const coversTabs = isCovered && breakpoint === 'desktop';
    const panelTop = breakpoint === 'desktop' ? plateHeight : headerHeight + STRIP_SHADOW;
    const Surface = opened && surfaces[opened.surface];
    // The tab a sheet opens on stays selected in other layouts. A refresh that drops the last spell
    // moves Spells to the layout's first choice, which stays selected if spells come back. So does a
    // Spells link for a character without spells.
    if (data && (!requested || (!hasSpells && requested === 'spells'))) setRequested(tab);

    const followPlateControl = (removed: Element) => {
        const plate = plateRef.current as unknown as Element | null;
        // A control only the old plate had, such as Rest, leaves focus in the sheet.
        focusWithoutScroll((plate && findPlateTwin(plate, removed)) ?? bodyRef.current);
    };

    const followBodyControl = (removed: Element) => {
        const body = bodyRef.current as unknown as Element | null;
        // Warnings move between the top of the page and the top of Play at 720 points. Anything else
        // that goes, such as with its section, leaves focus on the tab for what's showing now.
        focusWithoutScroll(
            (body && findWarningTwin(body, removed)) ??
                findWithin(headerRef.current, '[role="tab"][aria-selected="true"]'),
        );
    };

    const retry = () => {
        // The spinner replaces Try again, and on the web a focused button that goes drops focus to
        // the top of the page. The space around both stays, so it takes focus instead.
        if (Platform.OS === 'web') bodyRef.current?.focus();
        void refetch();
    };

    const selectTab = (next: SheetTab) => {
        close();
        setRequested(next);
        phonePlate.expand();
        if (next !== tab) positionsRef.current[next] = 0;
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    };

    const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        scroll.onScroll(event);
        phonePlate.onScroll(event);
    };

    const handlePlateLayout = (event: LayoutChangeEvent) => {
        phonePlate.onPlateLayout(event);
        setPlateHeight(event.nativeEvent.layout.height);
    };

    const handleScrollLayout = (event: LayoutChangeEvent) => {
        phonePlate.onScrollLayout(event);
        scroll.onLayout();
    };

    const handleContentSizeChange = (_width: number, height: number) => {
        phonePlate.onContentSizeChange(height);
        scroll.onContentSizeChange();
    };

    // On Android a sticky header can keep its old touch bounds after scrollTo(0), so a
    // finger moving even slightly cancels the next tab press. Keep it out of that transform.
    const separateHeader = Platform.OS === 'android';
    const header = (
        <View
            ref={headerRef}
            testID="sheet-header"
            onLayout={({ nativeEvent }) => setHeaderHeight(nativeEvent.layout.height)}
            style={[styles.header, separateHeader && styles.overlay]}
        >
            {/* The plate shown while loading has a Back link too, so it's kept in here with the rest. */}
            <View ref={plateRef} testID="sheet-plate-slot" onLayout={handlePlateLayout}>
                <FocusKeeper within={plateRef} onFocusRemoved={followPlateControl}>
                    {!data ? (
                        <Plate title="Character" />
                    ) : wide ? (
                        <WideSheetPlate sheet={data} testID="sheet-plate-wide" />
                    ) : phonePlate.compact ? (
                        <CompactSheetPlate sheet={data} testID="sheet-plate-compact" />
                    ) : (
                        <SheetPlate sheet={data} testID="sheet-plate-tall" />
                    )}
                </FocusKeeper>
            </View>
            {data && (
                <SheetTabs
                    activeTab={tab}
                    onSelect={selectTab}
                    includeSpells={hasSpells}
                    layout={breakpoint}
                    panelId={panelId}
                    covered={coversTabs}
                />
            )}
        </View>
    );

    return (
        <SurfaceContext
            value={{
                opened,
                open,
                openerRef,
                returnFocusTo,
                pageRef: scrollRef,
                panel: { ...panelSpan, top: panelTop, aboveKeyboard: keyboardSpace > 0 },
            }}
        >
            <Paper>
                {/* An edge-to-edge app isn't resized for the keyboard, which would cover the notes. */}
                <View
                    testID="sheet-keyboard-space"
                    style={[styles.safeArea, { paddingBottom: keyboardSpace }]}
                >
                    <SafeAreaView
                        // The plate and strip reach the sides of the window, so they and the body pad themselves.
                        edges={['top']}
                        mode={separateHeader ? 'margin' : 'padding'}
                        style={styles.safeArea}
                    >
                        {/* The panel's place is measured from here, below the status bar. */}
                        <View style={styles.safeArea}>
                            {separateHeader && header}
                            <ScrollView
                                ref={scrollRef}
                                testID="sheet-scroll"
                                style={[
                                    styles.scroll,
                                    Platform.OS === 'web' && webScrollStyle(headerHeight),
                                ]}
                                contentContainerStyle={[
                                    columns ? styles.exactHeight : styles.grow,
                                    separateHeader && { paddingTop: headerHeight },
                                ]}
                                keyboardShouldPersistTaps="handled"
                                stickyHeaderIndices={separateHeader ? undefined : [0]}
                                // The columns do the scrolling on a wide sheet. A browser has nothing to scroll
                                // here then, and turning it off would also turn off pinch zoom.
                                scrollEnabled={!columns || Platform.OS === 'web'}
                                onScroll={data && !wide ? handleScroll : undefined}
                                scrollEventThrottle={16}
                                onLayout={handleScrollLayout}
                                onContentSizeChange={handleContentSizeChange}
                                onTouchStart={scroll.onTouchStart}
                            >
                                {!separateHeader && header}
                                <View
                                    style={[
                                        columns ? styles.columnsArea : styles.grow,
                                        sidePadding,
                                    ]}
                                >
                                    <View
                                        ref={bodyRef}
                                        testID="sheet-body"
                                        tabIndex={-1}
                                        style={[
                                            styles.body,
                                            columns
                                                ? [styles.columns, columnRowStyle(breakpoint)]
                                                : [sheetBodyStyle, styles.grow],
                                            !data && wide && styles.wideMessage,
                                            !data &&
                                                breakpoint === 'desktop' &&
                                                styles.desktopMessage,
                                        ]}
                                    >
                                        {data ? (
                                            <FocusKeeper
                                                within={bodyRef}
                                                onFocusRemoved={followBodyControl}
                                            >
                                                {!wide && <Warnings warnings={data.warnings} />}
                                                <SheetColumns
                                                    sheet={data}
                                                    layout={breakpoint}
                                                    tab={tab}
                                                    panelId={panelId}
                                                    pageRef={scrollRef}
                                                    positionsRef={positionsRef}
                                                    covered={isCovered}
                                                />
                                            </FocusKeeper>
                                        ) : (
                                            <CardScaleProvider wide={wide}>
                                                <MissingSheet error={error} onRetry={retry} />
                                            </CardScaleProvider>
                                        )}
                                    </View>
                                </View>
                                {/* Lets the end of the page scroll clear of the system navigation bar. */}
                                {!columns && (
                                    <SafeAreaView testID="sheet-bottom-inset" edges={['bottom']} />
                                )}
                            </ScrollView>
                            {data && Surface && (
                                // Each opening starts afresh, so that its panel takes focus.
                                <Surface
                                    key={opened.opening}
                                    sheet={data}
                                    control={opened.control}
                                    onClose={close}
                                />
                            )}
                        </View>
                    </SafeAreaView>
                </View>
            </Paper>
        </SurfaceContext>
    );
}

/**
 * How much of the window the keyboard covers, in points. `KeyboardAvoidingView` gets this wrong as a
 * phone turns: Android gives the keyboard's new place before the window's new size. Together they left
 * the sheet no height, and Android takes focus from a field in a scroller with none.
 */
function useKeyboardSpace() {
    const { width, height } = useWindowDimensions();
    const [keyboard, setKeyboard] = useState<KeyboardMetrics | null>(null);

    useEffect(() => {
        // Android only sends the later pair.
        const [show, hide] =
            Platform.OS === 'ios'
                ? (['keyboardWillShow', 'keyboardWillHide'] as const)
                : (['keyboardDidShow', 'keyboardDidHide'] as const);
        const listeners = [
            Keyboard.addListener(show, ({ endCoordinates }) => setKeyboard(endCoordinates)),
            Keyboard.addListener(hide, () => setKeyboard(null)),
        ];
        return () => listeners.forEach((listener) => listener.remove());
    }, []);

    // One that's wider than the window is for the size the window is about to have.
    if (!keyboard || keyboard.width > width) return 0;
    return Math.max(height - keyboard.screenY, 0);
}

/** How far the strip's shadow falls below it, in points. A panel under the strip leaves it showing. */
const STRIP_SHADOW = 5;

/** Finds an element inside a view, on the web. */
function findWithin(view: ViewInstance | null, selector: string): Element | null {
    return (view as unknown as Element | null)?.querySelector(selector) ?? null;
}

/** Focuses a web element without the browser scrolling the sheet to it. */
function focusWithoutScroll(element: unknown) {
    (element as { focus?: (options: { preventScroll: boolean }) => void } | null)?.focus?.({
        preventScroll: true,
    });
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
        scrollPaddingTop: headerHeight + FOCUS_CLEARANCE,
        scrollPaddingBottom: FOCUS_CLEARANCE,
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
    // Lets the loading spinner center itself in the space the sheet will fill.
    grow: {
        flexGrow: 1,
    },
    // Holds the columns to the space under the header, so that they scroll instead of the page.
    exactHeight: {
        height: '100%',
    },
    body: {
        width: '100%',
        // It only takes focus from Try again, so a ring around it would mean nothing. The browser's
        // own ring has the style auto, which ignores the width.
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    // The space under the header. It grows from no height, because Android only reads a view's
    // flexBasis once.
    columnsArea: {
        flexGrow: 1,
        height: 0,
    },
    // Grows from no height too.
    columns: {
        flexDirection: 'row',
        flexGrow: 1,
        height: 0,
        maxWidth: SHEET_MAX_WIDTH,
        alignSelf: 'center',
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
    backToCharacters: {
        alignSelf: 'flex-start',
        marginTop: 14,
    },
});
