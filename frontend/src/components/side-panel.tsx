import {
    createContext,
    useContext,
    useEffect,
    useEffectEvent,
    useRef,
    type ReactNode,
    type RefObject,
} from 'react';
import {
    AccessibilityInfo,
    BackHandler,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type DimensionValue,
    type ViewInstance,
    type ViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { focusRings } from '@/components/focus-ring';
import { Heading, type HeadingLevel } from '@/components/heading';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { Paper } from '@/components/paper';
import { SHEET_MAX_WIDTH } from '@/components/sheet-plate/plate-frame';
import { useBreakpoint, type Breakpoint } from '@/hooks/use-breakpoint';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, dropShadow, fonts, typography } from '@/theme';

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
 * Props for a view inside a column that keep its controls out of reach while a `SidePanel` covers
 * them. The column itself keeps its width, and its contents stay mounted.
 *
 * @param covered - Whether a side panel is over the column.
 */
export function coveredProps(covered: boolean): ViewProps {
    // The browser would lose the column's scroll position with `display: none`.
    if (Platform.OS === 'web') return { inert: covered } as ViewProps;
    return { style: covered && styles.covered };
}

const SidePanelDismissContext = createContext<(() => void) | null>(null);

/**
 * Returns the enclosing `SidePanel`'s dismissal callback so an action inside its body or footer
 * closes the panel through the same path as Close and Back, returning focus to `returnFocusTo` on
 * native as well as web.
 */
export function useSidePanelDismiss(): (() => void) | null {
    return useContext(SidePanelDismissContext);
}

type SidePanelProps = {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    headerExtra?: ReactNode;
    closeLabel?: string;
    headingLevel?: HeadingLevel;
    width?: DimensionValue;
    topOffset?: number;
    returnFocusTo: RefObject<ViewInstance | null>;
    footer?: ReactNode | ((dismiss: () => void) => ReactNode);
    children: ReactNode;
};

/**
 * Side panel over the last column from 720 points. It isn't modal, so the other columns stay in use.
 * Give each logical panel its own `key`, so that replacing one moves focus into the next.
 *
 * @param props.open - Whether the panel is open.
 * @param props.onClose - Called when the player closes the panel.
 * @param props.title - The heading, and the dialog's name for screen readers.
 * @param props.subtitle - The character's name under the title, dropped in short windows.
 * @param props.headerExtra - An extra header control, such as Rest's short and long switch.
 * @param props.closeLabel - The Close button's name. Defaults to `'Close'`.
 * @param props.headingLevel - The heading's level. Defaults to 2.
 * @param props.width - Overrides the width worked out from the window.
 * @param props.topOffset - Space left above the panel, in points. Defaults to 0.
 * @param props.returnFocusTo - What gets focus when the panel closes, usually its opener.
 * @param props.footer - An action row pinned below the body, or a render function receiving `dismiss`.
 * @param props.children - The scrolling body.
 */
export function SidePanel({ open, ...props }: SidePanelProps) {
    return open ? <OpenSidePanel {...props} /> : null;
}

function OpenSidePanel({
    onClose,
    title,
    subtitle,
    headerExtra,
    closeLabel = 'Close',
    headingLevel = 2,
    width,
    topOffset = 0,
    returnFocusTo,
    footer,
    children,
}: Omit<SidePanelProps, 'open'>) {
    const window = useWindowDimensions();
    const breakpoint = useBreakpoint();
    const compact = window.height < MIN_TALL_HEIGHT;
    const titleScale = useTextScale(MAX_TITLE_SCALE);
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const closeRef = useRef<ViewInstance>(null);
    const dismiss = usePanelFocus({ closeRef, returnFocusTo, onClose });

    const handleKeyDown = (event: { key: string; defaultPrevented: boolean }) => {
        if (event.key === 'Escape' && !event.defaultPrevented) dismiss();
    };

    return (
        <SidePanelDismissContext.Provider value={dismiss}>
            <View
                role="dialog"
                aria-label={title}
                style={[
                    styles.frame,
                    { width: width ?? defaultPanelWidth(breakpoint, window.width), top: topOffset },
                ]}
                {...(Platform.OS === 'web' &&
                    ({ tabIndex: -1, onKeyDown: handleKeyDown } as object))}
            >
                <Paper style={styles.flex}>
                    <View
                        testID="side-panel-header"
                        style={[styles.header, compact && styles.headerCompact]}
                    >
                        <View style={[styles.headerRow, compact && styles.headerRowCompact]}>
                            <Pressable
                                ref={closeRef}
                                role="button"
                                aria-label={closeLabel}
                                hitSlop={CLOSE_HIT_SLOP}
                                onPress={dismiss}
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
                        style={styles.body}
                        contentContainerStyle={styles.bodyContent}
                        keyboardShouldPersistTaps="handled"
                    >
                        {children}
                    </ScrollView>

                    {footer != null && (
                        <View
                            testID="side-panel-footer"
                            style={[styles.footer, compact && styles.footerCompact]}
                        >
                            {typeof footer === 'function' ? footer(dismiss) : footer}
                        </View>
                    )}
                </Paper>
                <SafeAreaView edges={['bottom']} style={styles.safeBottom} />
            </View>
        </SidePanelDismissContext.Provider>
    );
}

/**
 * Moves focus to Close when the panel opens and back when it closes, and closes it for Android Back.
 * Returns the function that closes it.
 */
function usePanelFocus({
    closeRef,
    returnFocusTo,
    onClose,
}: {
    closeRef: RefObject<ViewInstance | null>;
    returnFocusTo: RefObject<ViewInstance | null>;
    onClose: () => void;
}) {
    const dismissedRef = useRef(false);
    const dismiss = () => {
        dismissedRef.current = true;
        onClose();
    };
    const handleBack = useEffectEvent(() => {
        dismiss();
        return true;
    });

    useEffect(() => {
        dismissedRef.current = false;
        focusView(closeRef.current);
        const back =
            Platform.OS === 'android'
                ? BackHandler.addEventListener('hardwareBackPress', () => handleBack())
                : null;
        return () => {
            back?.remove();
            // Choosing a tab closes the panel too, and focus should stay on the tab then. A browser
            // shows that by still having something focused.
            const returns =
                Platform.OS === 'web'
                    ? document.activeElement === document.body
                    : dismissedRef.current;
            // eslint-disable-next-line react-hooks/exhaustive-deps -- wants the opener as it is now
            if (returns) focusView(returnFocusTo.current);
        };
    }, [closeRef, returnFocusTo]);

    return dismiss;
}

/** Gives a view keyboard and screen reader focus. */
function focusView(view: ViewInstance | null) {
    if (!view) return;
    if (Platform.OS === 'web') {
        (view as unknown as HTMLElement).focus({ preventScroll: true });
        return;
    }
    requestAnimationFrame(() => {
        // RN 0.88 ignores focus() on a View in Expo Go, but Android focuses one that gains this prop.
        view.setNativeProps({ hasTVPreferredFocus: true });
        requestAnimationFrame(() => view.setNativeProps({ hasTVPreferredFocus: false }));
        AccessibilityInfo.sendAccessibilityEvent(view, 'focus');
    });
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    covered: { display: 'none' },
    frame: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        zIndex: 4,
        backgroundColor: colors.paper,
        borderLeftWidth: 2,
        borderLeftColor: colors.structural,
        boxShadow: `-5px 0 0 ${colors.accent}`,
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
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
