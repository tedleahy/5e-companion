import type { ReactNode } from 'react';
import { Modal } from 'react-native';

/** Props for presenting modal content on native and web. */
export type ModalPortalProps = {
    visible: boolean;
    onRequestClose: () => void;
    children: ReactNode;
};

/**
 * Presents modal sheet content in a native full-screen `Modal`, appearing immediately with no
 * animation and forwarding Android Back to `onRequestClose`.
 *
 * @param props.visible - Whether the modal is shown.
 * @param props.onRequestClose - Called when Android Back dismisses the modal.
 * @param props.children - The scrim and sheet content.
 */
export function ModalPortal({ visible, onRequestClose, children }: ModalPortalProps) {
    return (
        <Modal
            testID="bottom-sheet-modal"
            visible={visible}
            transparent
            animationType="none"
            statusBarTranslucent
            onRequestClose={onRequestClose}
        >
            {children}
        </Modal>
    );
}
