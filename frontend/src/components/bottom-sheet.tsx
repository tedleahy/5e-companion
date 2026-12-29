import { useContext, useRef, type ReactNode, type RefObject } from 'react';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
    type ViewInstance,
    type ViewProps,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { InsetPressable } from '@/components/inset-pressable';
import { colors, fonts } from '@/theme';

import { useDialogFocus, useScrollableBodyFocus } from './sheet-containers/dialog-focus';
import { ModalPortal } from './sheet-containers/modal-portal';

/** Space left showing above a tall bottom sheet so the dimmed page stays visible, in points. */
const SHEET_TOP_CLEARANCE = 96;
/** Base bottom padding below the Close row before any native system inset, in points. */
const SHEET_BOTTOM_PADDING = 18;
const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

type BottomSheetSurfaceProps = {
    title: string;
    subtitle?: string;
    onClose?: () => void;
    footer?: ReactNode;
    bottomInset?: number;
    dialogRef?: RefObject<ViewInstance | null>;
    dialogProps?: ViewProps;
    children: ReactNode;
};

/**
 * The card surface of a static bottom sheet: top structural border, upward rose shadow, pinned dim
 * title, scrolling body with 4 points of bottom clearance, optional pinned footer, and outlined
 * Close row. Carries no dialog role on its own so static library specimens are not open dialogs.
 *
 * @param props.title - Fallback visible title line when `subtitle` is omitted.
 * @param props.subtitle - Optional character name shown in the dim title line.
 * @param props.onClose - Called when Close is pressed.
 * @param props.footer - Optional non-scrolling action row pinned above Close.
 * @param props.bottomInset - Extra bottom padding for native system navigation bars. Defaults to 0.
 * @param props.dialogRef - Optional ref attached to the sheet surface when rendered as a live dialog.
 * @param props.dialogProps - Optional dialog semantics passed by `BottomSheet`.
 * @param props.children - The scrolling body content.
 */
export function BottomSheetSurface({
    title,
    subtitle,
    onClose,
    footer,
    bottomInset = 0,
    dialogRef,
    dialogProps,
    children,
}: BottomSheetSurfaceProps) {
    const { scrollProps, focusRingStyle } = useScrollableBodyFocus();

    return (
        <View
            ref={dialogRef}
            {...dialogProps}
            style={[
                styles.surface,
                bottomInset > 0 && { paddingBottom: SHEET_BOTTOM_PADDING + bottomInset },
            ]}
        >
            <Text style={styles.title}>{subtitle ?? title}</Text>
            <ScrollView
                testID="bottom-sheet-body"
                {...scrollProps}
                style={[styles.body, focusRingStyle]}
                contentContainerStyle={styles.bodyContent}
                keyboardShouldPersistTaps="handled"
            >
                {children}
            </ScrollView>
            {footer != null && (
                <View testID="bottom-sheet-footer" style={styles.footer}>
                    {footer}
                </View>
            )}
            <InsetPressable aria-label="Close" onPress={onClose} style={styles.closeButton}>
                <Text style={styles.closeLabel}>Close</Text>
            </InsetPressable>
        </View>
    );
}

type BottomSheetProps = {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    footer?: ReactNode;
    returnFocusTo?: RefObject<ViewInstance | null>;
    testID?: string;
    children: ReactNode;
};

/**
 * Static modal bottom sheet for phones. Appears immediately along the bottom edge over a scrim with
 * no slide or drag handle. Traps keyboard focus and marks the background inert on the web, closes
 * on scrim tap, Close, Escape, or Android Back, and returns focus to what opened it (or leaves
 * focus on an external usable control when closed externally).
 *
 * @param props.open - Whether the sheet is open.
 * @param props.onClose - Called when the player dismisses the sheet.
 * @param props.title - Accessible dialog name (`aria-label`) and fallback visible title.
 * @param props.subtitle - Optional character name shown in the dim title line.
 * @param props.footer - Optional non-scrolling action row pinned above Close.
 * @param props.returnFocusTo - Optional opener ref to focus on web when closing.
 * @param props.testID - Optional test identifier on the dialog element.
 * @param props.children - The scrolling body content.
 */
export function BottomSheet({
    open,
    onClose,
    title,
    subtitle,
    footer,
    returnFocusTo,
    testID,
    children,
}: BottomSheetProps) {
    const dialogRef = useRef<ViewInstance>(null);
    // Read insets outside the native Modal window, which lacks the root SafeAreaProvider.
    const insets = useContext(SafeAreaInsetsContext) ?? ZERO_INSETS;
    const markDismissed = useDialogFocus({
        open,
        modal: true,
        containerRef: dialogRef,
        returnFocusTo,
        onClose,
    });

    const dismiss = () => {
        markDismissed();
        onClose();
    };

    if (!open) return null;

    const webTabStop = Platform.OS === 'web' ? ({ tabIndex: -1 } as object) : undefined;
    const nativeBottomInset = Platform.OS === 'web' ? 0 : insets.bottom;
    const topClearance = Math.max(SHEET_TOP_CLEARANCE, Platform.OS === 'web' ? 0 : insets.top);

    return (
        <ModalPortal onRequestClose={dismiss}>
            <View
                testID="bottom-sheet-overlay"
                style={[styles.overlay, { paddingTop: topClearance }]}
            >
                <Pressable
                    testID="bottom-sheet-scrim"
                    accessible={false}
                    aria-hidden
                    onPress={dismiss}
                    style={[StyleSheet.absoluteFill, styles.scrim]}
                    {...webTabStop}
                />
                <BottomSheetSurface
                    title={title}
                    subtitle={subtitle}
                    onClose={dismiss}
                    footer={footer}
                    bottomInset={nativeBottomInset}
                    dialogRef={dialogRef}
                    dialogProps={{
                        testID,
                        role: 'dialog',
                        'aria-modal': true,
                        'aria-label': title,
                        accessibilityViewIsModal: true,
                        ...webTabStop,
                    }}
                >
                    {children}
                </BottomSheetSurface>
            </View>
        </ModalPortal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', paddingTop: SHEET_TOP_CLEARANCE },
    scrim: { backgroundColor: colors.scrim },
    surface: {
        flexShrink: 1,
        maxHeight: '100%',
        backgroundColor: colors.card,
        borderTopWidth: 2,
        borderTopColor: colors.structural,
        boxShadow: `0 -5px 0 ${colors.accent}`,
        paddingTop: 10,
        paddingHorizontal: 12,
        paddingBottom: SHEET_BOTTOM_PADDING,
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    title: {
        marginVertical: 4,
        marginHorizontal: 8,
        fontFamily: fonts.bold,
        fontSize: 11.5,
        color: colors.dim,
    },
    body: { flexShrink: 1, minHeight: 0 },
    // Leaves 4 points below the last control so the scroll clip does not trim its touch area.
    bodyContent: { paddingBottom: 4 },
    footer: { flexShrink: 0, marginTop: 8 },
    closeButton: {
        flexShrink: 0,
        minHeight: 48,
        marginTop: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: colors.structural,
    },
    closeLabel: {
        fontFamily: fonts.bold,
        fontSize: 15,
        color: colors.structural,
        textAlign: 'center',
    },
});
