import { useContext, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { InsetPressable } from '@/components/inset-pressable';
import { colors, fonts } from '@/theme';

import { useReturnFocus } from './sheet-containers/focus';
import { ModalPortal } from './sheet-containers/modal-portal';
import type { SurfaceFooter } from './sheet-containers/surface-page';
import { useScrollPlace } from './sheet-containers/use-scroll-place';

/** Space left showing above a tall bottom sheet so the dimmed page stays visible, in points. */
const SHEET_TOP_CLEARANCE = 96;
/** Space below the Close row, before any system navigation bar, in points. */
const SHEET_BOTTOM_PADDING = 18;

type BottomSheetProps = {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    footer?: SurfaceFooter;
    returnFocusTo?: RefObject<ViewInstance | null>;
    children: ReactNode;
};

/**
 * Static modal sheet along the bottom of a phone, over a scrim. The scrim, Close, Escape and Android
 * Back all close it, and focus goes back to whatever opened it.
 *
 * @param props.open - Whether the sheet is open.
 * @param props.onClose - Called when the player dismisses the sheet.
 * @param props.title - The dialog's name, also shown when there's no `subtitle`.
 * @param props.subtitle - The character's name, shown in the dim title line.
 * @param props.footer - An action row pinned above Close, or a function that gets what closes the sheet.
 * @param props.returnFocusTo - What gets focus on closing. A browser remembers the opener without it,
 *   until a resize replaces either.
 * @param props.children - The scrolling body.
 */
export function BottomSheet({ open, ...props }: BottomSheetProps) {
    return open ? <OpenBottomSheet {...props} /> : null;
}

function OpenBottomSheet({
    onClose,
    title,
    subtitle,
    footer,
    returnFocusTo,
    children,
}: Omit<BottomSheetProps, 'open'>) {
    const dismiss = useReturnFocus(returnFocusTo, onClose);
    const scrollPlace = useScrollPlace();
    // Read here because the native modal's window has no safe area provider.
    const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;

    return (
        <ModalPortal label={title} onDismiss={dismiss}>
            <View pointerEvents="box-none" style={styles.overlay}>
                <View
                    testID="bottom-sheet"
                    style={[styles.surface, { paddingBottom: SHEET_BOTTOM_PADDING + bottom }]}
                >
                    <Text style={styles.title}>{subtitle ?? title}</Text>
                    <ScrollView
                        {...scrollPlace}
                        testID="bottom-sheet-body"
                        style={styles.body}
                        contentContainerStyle={styles.bodyContent}
                        keyboardShouldPersistTaps="handled"
                    >
                        {children}
                    </ScrollView>
                    {footer != null && (
                        <View style={styles.footer}>
                            {typeof footer === 'function' ? footer(dismiss) : footer}
                        </View>
                    )}
                    <InsetPressable aria-label="Close" onPress={dismiss} style={styles.closeButton}>
                        <Text style={styles.closeLabel}>Close</Text>
                    </InsetPressable>
                </View>
            </View>
        </ModalPortal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', paddingTop: SHEET_TOP_CLEARANCE },
    surface: {
        flexShrink: 1,
        maxHeight: '100%',
        backgroundColor: colors.card,
        borderTopWidth: 2,
        borderTopColor: colors.structural,
        boxShadow: `0 -5px 0 ${colors.accent}`,
        paddingTop: 10,
        paddingHorizontal: 12,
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
