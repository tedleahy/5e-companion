import { useRef, useState, type ReactNode, type RefObject } from 'react';
import {
    Platform,
    ScrollView,
    StyleSheet,
    useWindowDimensions,
    View,
    type ScrollViewInstance,
    type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CharacterSheet } from '@/api/character-sheet';
import { hasSpellAccess, sheetSections, type SheetTab } from '@/components/sheet-tabs';
import { SHEET_MAX_WIDTH } from '@/components/sheet-plate/plate-frame';
import { coveredProps } from '@/components/side-panel';
import { breakpointForWidth, type Breakpoint } from '@/hooks/use-breakpoint';
import { useSidePadding } from '@/hooks/use-side-padding';

import { SectionMoverContext } from './section-mover';
import { useSectionScroll, type ScrollPositions } from './section-scroll';
import { SECTION_CONTENT } from './sections';
import { Warnings } from './warnings';

type SheetColumnsProps = {
    sheet: CharacterSheet;
    layout: Breakpoint;
    tab: SheetTab;
    panelId: string;
    pageRef: RefObject<ScrollViewInstance | null>;
    positionsRef: ScrollPositions;
    covered: boolean;
};

/**
 * The sections under a sheet's plate and tabs: the ones that are always on screen, then the selected
 * tab's. On a wide sheet each is a column that scrolls on its own, in a row that the caller lays out.
 * A phone has just the selected tab's, which grows to fit and scrolls with the page.
 *
 * A section on screen before and after a resize stays mounted, so it keeps its keyboard focus and
 * anything typed or opened in it.
 *
 * @param props.sheet - The character to show.
 * @param props.layout - The window's layout.
 * @param props.tab - The selected tab, from `selectedSheetTab` for the same layout.
 * @param props.panelId - The id for the selected tab's section, which the tab's `aria-controls` names.
 * @param props.pageRef - The phone's scroller, which moves its one section.
 * @param props.positionsRef - Where each section is scrolled to, which the phone's scroller shares.
 * @param props.covered - Whether a side panel is over the last column.
 */
export function SheetColumns({
    sheet,
    layout,
    tab,
    panelId,
    pageRef,
    positionsRef,
    covered,
}: SheetColumnsProps) {
    const { permanent, tabs } = sheetSections(layout, hasSpellAccess(sheet));
    const sections = [...permanent, ...tabs.filter(({ key }) => key === tab)];
    const scrolls = layout !== 'phone';

    return sections.map(({ key, label }) => {
        const Content = SECTION_CONTENT[key];
        return (
            // Keyed by section, so that a newly chosen tab is a new scroller, starting at the top.
            <Column
                key={key}
                section={key}
                label={label}
                panelId={key === tab ? panelId : undefined}
                scrolls={scrolls}
                pageRef={pageRef}
                positionsRef={positionsRef}
                covered={covered && key === tab}
            >
                {/* Play never leaves a wide screen, so a tab switch can't hide them here. */}
                {scrolls && key === 'play' && <Warnings warnings={sheet.warnings} />}
                <Content sheet={sheet} />
            </Column>
        );
    });
}

type ColumnProps = {
    section: SheetTab;
    label: string;
    panelId?: string;
    scrolls: boolean;
    pageRef: RefObject<ScrollViewInstance | null>;
    positionsRef: ScrollPositions;
    covered: boolean;
    children: ReactNode;
};

/**
 * One section. It's a `ScrollView` even on a phone, where it doesn't scroll, because changing to
 * another component at 720 points would remount everything inside.
 *
 * @param props.section - The section's key.
 * @param props.label - The section's name, for screen readers.
 * @param props.panelId - The id to give the selected tab's section. Left out for the others.
 * @param props.scrolls - Whether it scrolls on its own, rather than with the page.
 * @param props.pageRef - What scrolls it otherwise.
 * @param props.positionsRef - Where each section is scrolled to.
 * @param props.covered - Whether a side panel is over it.
 * @param props.children - The section's blocks.
 */
function Column({
    section,
    label,
    panelId,
    scrolls,
    pageRef,
    positionsRef,
    covered,
    children,
}: ColumnProps) {
    const scrollRef = useRef<ScrollViewInstance>(null);
    const scroll = useSectionScroll({ scrollRef, positionsRef, section, active: scrolls });
    const [height, setHeight] = useState<number>();
    const { style: coveredStyle, ...coveredWebProps } = coveredProps(covered);

    const moveBy = (distance: number) => {
        const scroller = (scrolls ? scrollRef : pageRef).current;
        // React Native Web reports a scroll late, so ask the browser.
        const y =
            Platform.OS === 'web'
                ? ((scroller as unknown as Element | null)?.scrollTop ?? 0)
                : (positionsRef.current[section] ?? 0);
        scroller?.scrollTo({ y: y + distance, animated: false });
    };

    return (
        <ScrollView
            {...scroll}
            ref={scrollRef}
            scrollEventThrottle={16}
            testID={`sheet-column-${section}`}
            id={panelId}
            // Not `region`. React Native Web draws that as a `section` and `tabpanel` as a `div`, so
            // Stats would remount as it changes between a tab and a column.
            role={panelId ? 'tabpanel' : 'group'}
            aria-label={label}
            style={[
                scrolls ? styles.column : styles.page,
                Platform.OS === 'web' && (scrolls ? webColumn : webPage),
            ]}
            contentContainerStyle={scrolls && sheetBodyStyle}
            keyboardShouldPersistTaps="handled"
            // A browser scrolls the page instead when nothing overflows, and turning this off there
            // would stop a finger from scrolling at all.
            scrollEnabled={scrolls || Platform.OS === 'web'}
        >
            {/* Hidden blocks take no space on Android and iOS, which would move the column to the top. */}
            <View
                testID="column-space"
                onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
                style={coveredStyle && { height }}
            >
                <View {...coveredWebProps} style={[styles.blocks, coveredStyle]}>
                    <SectionMoverContext value={moveBy}>{children}</SectionMoverContext>
                </View>
            </View>
            {/* Lets the end of the column scroll clear of the system navigation bar. */}
            {scrolls && <SafeAreaView testID="sheet-bottom-inset" edges={['bottom']} />}
        </ScrollView>
    );
}

/** The space between a section's blocks, in points. */
const BLOCK_GAP = 13;

/** The space around and between a section's blocks, on a phone and in a column. */
export const sheetBodyStyle = {
    paddingTop: 17,
    paddingHorizontal: 12,
    paddingBottom: 16,
    gap: BLOCK_GAP,
};

/** The space around and between a wide sheet's columns, in points. */
const COLUMN_ROWS = {
    tablet: { paddingHorizontal: 16, columnGap: 16 },
    desktop: { paddingHorizontal: 22, columnGap: 24 },
};

/** The row that holds a layout's columns. It lines them up with the strip's cells. */
export function columnRowStyle(layout: Breakpoint) {
    return layout === 'desktop' ? COLUMN_ROWS.desktop : COLUMN_ROWS.tablet;
}

/**
 * Where a side panel goes to cover the last column, from the middle of the gap before it to the edge of
 * the window. It's worked out rather than measured, because a browser doesn't report a column that
 * moves without changing size.
 */
export function usePanelSpan(): { width: number; endInset: number } {
    const { width } = useWindowDimensions();
    const { paddingLeft, paddingRight } = useSidePadding();
    const layout = breakpointForWidth(width);
    const { paddingHorizontal, columnGap } = columnRowStyle(layout);
    const count = sheetSections(layout, true).permanent.length + 1;

    const available = width - paddingLeft - paddingRight;
    const row = Math.min(available, SHEET_MAX_WIDTH);
    const column = (row - 2 * paddingHorizontal - (count - 1) * columnGap) / count;
    // Only the backgrounds go on past the widest row and beside a camera cutout.
    const endInset = (available - row) / 2 + paddingRight;

    return { width: Math.ceil(endInset + paddingHorizontal + column + columnGap / 2), endInset };
}

/**
 * The space a browser leaves beside a control when it scrolls to one that takes keyboard focus, in
 * points. It fits the strip's 5-point shadow and the control's focus ring.
 */
export const FOCUS_CLEARANCE = 12;

// React Native's types don't know the styles in these two.
const webColumn = {
    // Text wraps differently at each width. Following it would move the column off its place.
    overflowAnchor: 'none',
    scrollPaddingTop: FOCUS_CLEARANCE,
    scrollPaddingBottom: FOCUS_CLEARANCE,
} as ViewStyle;

/**
 * Stops a phone's section from cutting off its cards' shadows and focus rings. React Native Web sets
 * each direction on a `ScrollView`, which `overflow` alone doesn't replace.
 */
const webPage = {
    overflowX: 'visible',
    overflowY: 'visible',
} as ViewStyle;

const styles = StyleSheet.create({
    // An equal share of the row, however wide the content.
    column: {
        flexGrow: 1,
        flexShrink: 1,
        width: 0,
    },
    page: {
        flexGrow: 0,
        flexShrink: 0,
        width: '100%',
    },
    blocks: {
        gap: BLOCK_GAP,
    },
});
