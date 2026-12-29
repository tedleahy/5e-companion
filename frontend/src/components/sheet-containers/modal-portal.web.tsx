import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { StyleSheet, View } from 'react-native';

import type { ModalPortalProps } from './modal-portal';

/**
 * Presents modal sheet content in a fixed `document.body` portal on the web, avoiding React Native
 * Web's `<Modal>` wrapper dialogs and extra focus-bracket tab stops. Falls back to inline rendering
 * when no real DOM is present (such as Jest with `mockWebPage`).
 *
 * @param props.visible - Whether the modal is shown.
 * @param props.onRequestClose - Unused on the web, where `BottomSheet` handles Escape directly.
 * @param props.children - The scrim and sheet content.
 */
export function ModalPortal({ visible, children }: ModalPortalProps) {
    const [host] = useState<HTMLDivElement | null>(() => {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
            return null;
        }
        const element = document.createElement('div');
        element.dataset.testid = 'bottom-sheet-portal';
        Object.assign(element.style, {
            position: 'fixed',
            inset: '0',
            zIndex: '1000',
            display: 'flex',
            flexDirection: 'column',
        });
        return element;
    });

    useLayoutEffect(() => {
        if (!visible || !host || !document.body) return;
        document.body.appendChild(host);
        return () => host.remove();
    }, [visible, host]);

    if (!visible) return null;
    if (host) return createPortal(children, host);
    return <View style={StyleSheet.absoluteFill}>{children}</View>;
}
