import { useEffect, useEffectEvent, useRef, type ReactNode, type RefObject } from 'react';
import {
    BackHandler,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type DimensionValue,
    type StyleProp,
    type ViewInstance,
    type ViewProps,
    type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { FocusKeeper } from '@/components/focus-keeper';
import { focusRings } from '@/components/focus-ring';
import { Heading, type HeadingLevel } from '@/components/heading';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { Paper } from '@/components/paper';
import { SHEET_MAX_WIDTH } from '@/components/sheet-plate/plate-frame';
import { useBreakpoint, type Breakpoint } from '@/hooks/use-breakpoint';
import { useFocusVisible, usePressFeedback } from '@/hooks/use-press-feedback';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, dropShadow, fonts, typography } from '@/theme';

import { useDialogFocus, useOverflowFocusable } from './sheet-containers/dialog-focus';

/** Windows shorter than this collapse the panel header to one row, matching `WideSheetPlate`. */
const MIN_TALL_HEIGHT = 480;
/** Desktop panel width at 1440 points and up, covering the third column. */
const DESKTOP_PANEL_WIDTH = 484;
/** Brings the 32×32 Close icon button up to a 44×44 touch target. */
const CLOSE_HIT_SLOP: HitSlop = 6;
/** Caps title growth at Android's double text size so short-window headers stay one row. */
const MAX_TITLE_SCALE = 1.4;
const TITLE_TEXT = { fontSize: typography.nameDesktop.fontSize, lineHeight: 23 };

function defaultPanelWidth(breakpoint: Breakpoint, windowWidth: number): DimensionValue {
    if (breakpoint !== 'desktop') return '50%';
    if (windowWidth >= SHEET_MAX_WIDTH) return DESKTOP_PANEL_WIDTH;
    // Third column width plus right padding (22) and half the 24-point column gap (12).
    return Math.round((windowWidth - 92) / 3 + 34);
}

/**
 * Native props that block pointer hits and screen-reader focus from reaching a column covered by an
 * open `SidePanel`. Combine with `SidePanel`'s `coveredRefs` for web `inert`.
 *
 * @param covered - Whether a side panel currently covers this column.
 */
export function coveredAreaProps(
    covered: boolean,
): Pick<
    ViewProps,
    | 'pointerEvents'
    | 'importantForAccessibility'
    | 'accessibilityElementsHidden'
    | 'aria-hidden'
    | 'collapsable'
> {
    return {
        pointerEvents: covered ? 'none' : 'auto',
        importantForAccessibility: covered ? 'no-hide-descendants' : 'auto',
        accessibilityElementsHidden: covered,
        'aria-hidden': covered || undefined,
        // Keeps Android Fabric from flattening this host View and dropping importantForAccessibility.
        collapsable: false,
    };
}

type SidePanelSurfaceProps = {
    title: string;
    subtitle?: string;
    headerExtra?: ReactNode;
    closeLabel?: string;
    headingLevel?: HeadingLevel;
    compact?: boolean;
    onClose?: () => void;
    footer?: ReactNode;
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
};

/**
 * The visual chrome of a wide side panel: structural header with Close (`×`), title, optional
 * subtitle and extra control, scrolling body on `Paper`, and optional pinned footer. Carries no
 * dialog role on its own so static library specimens are not open dialogs.
 *
 * @param props.title - Heading text shown in the header plate.
 * @param props.subtitle - Optional character name shown under the title in tall windows.
 * @param props.headerExtra - Optional header control, under the title normally or beside it when compact.
 * @param props.closeLabel - Accessible name for the Close icon button. Defaults to `'Close'`.
 * @param props.headingLevel - Semantic heading depth for `title`. Defaults to `2`.
 * @param props.compact - Collapses the header to one row without subtitle. Defaults to `height < 480`.
 * @param props.onClose - Called when Close is pressed.
 * @param props.footer - Optional non-scrolling footer pinned below the body.
 * @param props.children - The scrolling body content.
 * @param props.style - Optional extra styles on the outer panel frame.
 */
export function SidePanelSurface({
    title,
    subtitle,
    headerExtra,
    closeLabel = 'Close',
    headingLevel = 2,
    compact: compactProp,
    onClose,
    footer,
    children,
    style,
}: SidePanelSurfaceProps) {
    const { height } = useWindowDimensions();
    const compact = compactProp ?? height < MIN_TALL_HEIGHT;
    const titleScale = useTextScale(MAX_TITLE_SCALE);
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const { overflows, onLayout, onContentSizeChange } = useOverflowFocusable();
    const bodyFocus = useFocusVisible();
    const webScrollProps =
        Platform.OS === 'web' && overflows
            ? ({ tabIndex: 0, ...bodyFocus.handlers } as object)
            : undefined;

    return (
        <View style={[styles.frame, style]}>
            <Paper style={styles.flex}>
                <View
                    testID="side-panel-header"
                    style={[styles.header, compact && styles.headerCompact]}
                >
                    <View style={[styles.headerRow, compact && styles.headerRowCompact]}>
                        <Pressable
                            role="button"
                            aria-label={closeLabel}
                            hitSlop={CLOSE_HIT_SLOP}
                            onPress={onClose}
                            {...handlers}
                            style={[
                                styles.closeButton,
                                pressed && styles.closeButtonPressed,
                                focusVisible && focusRings.plate,
                            ]}
                        >
                            <HitArea hitSlop={CLOSE_HIT_SLOP} />
                            <Svg
                                aria-hidden
                                width={16}
                                height={16}
                                viewBox="0 0 16 16"
                                fill="none"
                                strokeWidth={1.8}
                            >
                                <Path d="M4 4l8 8M12 4l-8 8" stroke={colors.onStructural} />
                            </Svg>
                        </Pressable>
                        <View style={styles.identity}>
                            <Heading
                                level={headingLevel}
                                numberOfLines={1}
                                allowFontScaling={false}
                                style={[styles.title, scaleText(TITLE_TEXT, titleScale)]}
                            >
                                {title}
                            </Heading>
                            {!compact && subtitle != null && (
                                <Text style={styles.subtitle}>{subtitle}</Text>
                            )}
                        </View>
                    </View>
                    {headerExtra != null && (
                        <View style={compact ? styles.headerExtraCompact : styles.headerExtra}>
                            {headerExtra}
                        </View>
                    )}
                </View>

                <ScrollView
                    testID="side-panel-body"
                    onLayout={onLayout}
                    onContentSizeChange={onContentSizeChange}
                    style={[styles.body, bodyFocus.focusVisible && focusRings.card]}
                    contentContainerStyle={styles.bodyContent}
                    keyboardShouldPersistTaps="handled"
                    {...webScrollProps}
                >
                    {children}
                </ScrollView>

                {footer != null && (
                    <View
                        testID="side-panel-footer"
                        style={[styles.footer, compact && styles.footerCompact]}
                    >
                        {footer}
                    </View>
                )}
            </Paper>
        </View>
    );
}

type SidePanelProps = Omit<SidePanelSurfaceProps, 'onClose'> & {
    open: boolean;
    onClose: () => void;
    width?: DimensionValue;
    topOffset?: number;
    coveredRefs?: readonly RefObject<ViewInstance | null>[];
    returnFocusTo?: RefObject<ViewInstance | null>;
    testID?: string;
};

/**
 * Non-modal side panel for tablets and desktops (`720` points and up). Covers the last column
 * without a scrim or focus trap so neighboring columns stay usable, while marking `coveredRefs`
 * inert on the web. Closes on Close, web Escape, or Android Back, and returns focus to what
 * opened it.
 *
 * @param props.open - Whether the panel is open.
 * @param props.onClose - Called when the player closes the panel.
 * @param props.title - Accessible dialog name (`aria-label`) and header heading text.
 * @param props.subtitle - Optional character name under the title (hidden below `480` tall).
 * @param props.headerExtra - Optional extra header control (such as Rest's short/long switch).
 * @param props.closeLabel - Accessible name for the Close icon button. Defaults to `'Close'`.
 * @param props.headingLevel - Semantic heading depth for `title`. Defaults to `2`.
 * @param props.compact - Overrides the short-window one-row header. Defaults to `height < 480`.
 * @param props.width - Optional width override for aligning to measured column bounds.
 * @param props.topOffset - Optional top offset in points (such as below a tablet strip). Defaults to `0`.
 * @param props.coveredRefs - Refs to covered DOM regions marked `inert` on web while open.
 * @param props.returnFocusTo - Optional opener ref to focus on web when closing.
 * @param props.footer - Optional non-scrolling footer pinned below the body.
 * @param props.testID - Optional test identifier on the dialog container.
 * @param props.style - Optional extra styles on the outer positioned dialog.
 * @param props.children - The scrolling body content.
 */
export function SidePanel({
    open,
    onClose,
    title,
    width,
    topOffset = 0,
    coveredRefs,
    returnFocusTo,
    testID,
    style,
    ...surfaceProps
}: SidePanelProps) {
    const breakpoint = useBreakpoint();
    const { width: windowWidth } = useWindowDimensions();
    const panelRef = useRef<ViewInstance>(null);
    const handleClose = useEffectEvent(onClose);
    const keepFocusInside = useDialogFocus({
        open,
        modal: false,
        containerRef: panelRef,
        returnFocusTo,
        coveredRefs,
        onClose,
    });

    useEffect(() => {
        if (!open || Platform.OS !== 'android') return;
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            handleClose();
            return true;
        });
        return () => subscription.remove();
    }, [open]);

    if (!open) return null;

    const resolvedWidth = width ?? defaultPanelWidth(breakpoint, windowWidth);
    const webPanelProps = Platform.OS === 'web' ? ({ tabIndex: -1 } as object) : undefined;

    return (
        <View
            ref={panelRef}
            testID={testID}
            role="dialog"
            aria-label={title}
            style={[styles.dialog, { width: resolvedWidth, top: topOffset }, style]}
            {...webPanelProps}
        >
            <FocusKeeper within={panelRef} onFocusRemoved={keepFocusInside}>
                <SidePanelSurface
                    {...surfaceProps}
                    title={title}
                    onClose={onClose}
                    style={styles.innerSurface}
                />
                <SafeAreaView edges={['bottom']} style={styles.safeBottom} />
            </FocusKeeper>
        </View>
    );
}

const PANEL_CHROME = {
    backgroundColor: colors.paper,
    borderLeftWidth: 2,
    borderLeftColor: colors.structural,
    boxShadow: `-5px 0 0 ${colors.accent}`,
};

const styles = StyleSheet.create({
    flex: { flex: 1 },
    dialog: {
        ...PANEL_CHROME,
        position: 'absolute',
        right: 0,
        bottom: 0,
        zIndex: 4,
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    frame: { ...PANEL_CHROME, flex: 1 },
    innerSurface: { borderLeftWidth: 0, boxShadow: 'none' },
    header: {
        flexShrink: 0,
        paddingVertical: 13,
        paddingHorizontal: 14,
        gap: 10,
        backgroundColor: colors.structural,
        boxShadow: dropShadow(5, 'accent'),
        zIndex: 3,
    },
    headerCompact: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 6,
        paddingHorizontal: 12,
        gap: 10,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    headerRowCompact: { flex: 1, minWidth: 0 },
    closeButton: {
        position: 'relative',
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    closeButtonPressed: { boxShadow: `inset 0 0 0 2px ${colors.onStructural}` },
    identity: { flex: 1, minWidth: 0 },
    title: { ...typography.nameDesktop, color: colors.onStructural },
    subtitle: { marginTop: 2, fontFamily: fonts.medium, fontSize: 12, color: colors.onStructural },
    headerExtra: { width: '100%' },
    headerExtraCompact: { flex: 2, minWidth: 0 },
    body: { flex: 1, minHeight: 0 },
    bodyContent: { paddingTop: 17, paddingHorizontal: 12, paddingBottom: 16, gap: 13 },
    footer: { flexShrink: 0, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 },
    footerCompact: { paddingTop: 8, paddingBottom: 12 },
    safeBottom: { backgroundColor: colors.paper },
});
