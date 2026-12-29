import { useRef, type ReactNode, type RefObject } from 'react';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusKeeper } from '@/components/focus-keeper';
import { focusRings } from '@/components/focus-ring';
import { InsetPressable } from '@/components/inset-pressable';
import { useFocusVisible } from '@/hooks/use-press-feedback';
import { colors, fonts } from '@/theme';

import { useDialogFocus, useOverflowFocusable } from './sheet-containers/dialog-focus';
import { ModalPortal } from './sheet-containers/modal-portal';

/** Space left showing above a tall bottom sheet so the dimmed page stays visible, in points. */
const SHEET_TOP_CLEARANCE = 96;

type BottomSheetSurfaceProps = {
    title: string;
    subtitle?: string;
    closeLabel?: string;
    onClose?: () => void;
    footer?: ReactNode;
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
};

/**
 * The card surface of a static bottom sheet: top structural border, upward rose shadow, pinned dim
 * title, scrolling body with 4 points of bottom clearance, optional pinned footer, and outlined
 * Close row. Carries no dialog role on its own so static library specimens are not open dialogs.
 *
 * @param props.title - Fallback visible title line when `subtitle` is omitted.
 * @param props.subtitle - Optional character name shown in the dim title line.
 * @param props.closeLabel - Visible label for the Close row. Defaults to `'Close'`.
 * @param props.onClose - Called when Close is pressed.
 * @param props.footer - Optional non-scrolling action row pinned above Close.
 * @param props.children - The scrolling body content.
 * @param props.style - Optional extra styles on the card surface.
 */
export function BottomSheetSurface({
    title,
    subtitle,
    closeLabel = 'Close',
    onClose,
    footer,
    children,
    style,
}: BottomSheetSurfaceProps) {
    const { overflows, onLayout, onContentSizeChange } = useOverflowFocusable();
    const { focusVisible, handlers } = useFocusVisible();
    const webScrollProps =
        Platform.OS === 'web' && overflows ? ({ tabIndex: 0, ...handlers } as object) : undefined;

    return (
        <View style={[styles.surface, style]}>
            <Text style={styles.title}>{subtitle ?? title}</Text>
            <ScrollView
                testID="bottom-sheet-body"
                onLayout={onLayout}
                onContentSizeChange={onContentSizeChange}
                style={[styles.body, focusVisible && focusRings.card]}
                contentContainerStyle={styles.bodyContent}
                keyboardShouldPersistTaps="handled"
                {...webScrollProps}
            >
                {children}
            </ScrollView>
            {footer != null && (
                <View testID="bottom-sheet-footer" style={styles.footer}>
                    {footer}
                </View>
            )}
            <InsetPressable onPress={onClose} style={styles.closeButton}>
                <Text style={styles.closeLabel}>{closeLabel}</Text>
            </InsetPressable>
        </View>
    );
}

type BottomSheetProps = Omit<BottomSheetSurfaceProps, 'onClose' | 'style'> & {
    open: boolean;
    onClose: () => void;
    returnFocusTo?: RefObject<ViewInstance | null>;
    testID?: string;
};

/**
 * Static modal bottom sheet for phones. Appears immediately along the bottom edge over a scrim with
 * no slide or drag handle. Traps keyboard focus and marks the background inert on the web, closes
 * on scrim tap, Close, Escape, or Android Back, and returns focus to what opened it.
 *
 * @param props.open - Whether the sheet is open.
 * @param props.onClose - Called when the player dismisses the sheet.
 * @param props.title - Accessible dialog name (`aria-label`) and fallback visible title.
 * @param props.subtitle - Optional character name shown in the dim title line.
 * @param props.closeLabel - Visible label for the Close row. Defaults to `'Close'`.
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
    closeLabel = 'Close',
    footer,
    returnFocusTo,
    testID,
    children,
}: BottomSheetProps) {
    const dialogRef = useRef<ViewInstance>(null);
    const keepFocusInside = useDialogFocus({
        open,
        modal: true,
        containerRef: dialogRef,
        returnFocusTo,
        onClose,
    });

    if (!open) return null;

    const webTabStop = Platform.OS === 'web' ? ({ tabIndex: -1 } as object) : undefined;

    return (
        <ModalPortal visible={open} onRequestClose={onClose}>
            <View testID="bottom-sheet-overlay" style={styles.overlay}>
                <Pressable
                    testID="bottom-sheet-scrim"
                    accessible={false}
                    aria-hidden
                    onPress={onClose}
                    style={[StyleSheet.absoluteFill, styles.scrim]}
                    {...webTabStop}
                />
                <View
                    ref={dialogRef}
                    testID={testID}
                    role="dialog"
                    aria-modal
                    aria-label={title}
                    accessibilityViewIsModal
                    style={[styles.chrome, styles.dialog]}
                    {...webTabStop}
                >
                    <FocusKeeper within={dialogRef} onFocusRemoved={keepFocusInside}>
                        <BottomSheetSurface
                            title={title}
                            subtitle={subtitle}
                            closeLabel={closeLabel}
                            onClose={onClose}
                            footer={footer}
                            style={styles.innerSurface}
                        >
                            {children}
                        </BottomSheetSurface>
                        <SafeAreaView edges={['bottom']} style={styles.safeBottom} />
                    </FocusKeeper>
                </View>
            </View>
        </ModalPortal>
    );
}

const SHEET_CHROME = {
    flexShrink: 1,
    maxHeight: '100%' as const,
    backgroundColor: colors.card,
    borderTopWidth: 2,
    borderTopColor: colors.structural,
    boxShadow: `0 -5px 0 ${colors.accent}`,
};

const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', paddingTop: SHEET_TOP_CLEARANCE },
    scrim: { backgroundColor: colors.scrim },
    chrome: SHEET_CHROME,
    dialog: { outlineStyle: 'solid', outlineWidth: 0 },
    surface: { ...SHEET_CHROME, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 18 },
    innerSurface: { borderTopWidth: 0, boxShadow: 'none' },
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
    safeBottom: { backgroundColor: colors.card },
});
