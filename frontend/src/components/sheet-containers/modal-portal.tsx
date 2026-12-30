import { use, useEffect, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

import { ModalTurnContext } from './surface-context';

export type ModalPortalProps = {
    label: string;
    onDismiss: () => void;
    children: ReactNode;
};

/** Lets the player turn an iPhone with a sheet open. It's kept upright otherwise. */
const ORIENTATIONS = ['portrait' as const, 'landscape' as const];

/**
 * The scrim and full-screen layer a modal sheet opens in, as a native window without animation.
 *
 * @param props.label - The dialog's name for screen readers.
 * @param props.onDismiss - Called for Android Back, Escape on the web, or a tap on the scrim.
 * @param props.children - The sheet. Its empty space has to let taps through to the scrim.
 */
export function ModalPortal({ label, onDismiss, children }: ModalPortalProps) {
    const { canShow, onShownChange } = use(ModalTurnContext);
    useEffect(() => () => onShownChange?.(false), [onShownChange]);

    return (
        <Modal
            visible={canShow}
            onShow={() => onShownChange?.(true)}
            transparent
            animationType="none"
            statusBarTranslucent
            supportedOrientations={ORIENTATIONS}
            onRequestClose={onDismiss}
        >
            <View role="dialog" aria-label={label} aria-modal style={styles.layer}>
                <Pressable
                    testID="modal-scrim"
                    accessible={false}
                    aria-hidden
                    onPress={onDismiss}
                    style={[StyleSheet.absoluteFill, styles.scrim]}
                />
                {children}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    layer: { flex: 1 },
    scrim: { backgroundColor: colors.scrim },
});
