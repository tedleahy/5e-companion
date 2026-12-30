import { useLayoutEffect, useRef } from 'react';

import { colors } from '@/theme';

import type { ModalPortalProps } from './modal-portal';

/** Clears the browser's default dim `::backdrop` so only `colors.scrim` paints once. */
const CLEAR_BACKDROP_CSS = 'dialog[data-sheet-modal]::backdrop { background: none; }';

/**
 * The web's modal layer: a `<dialog>`, because `showModal()` makes the page behind it inert, moves
 * focus in, and gives focus back to the opener on `close()`.
 *
 * @param props.label - The dialog's name for screen readers.
 * @param props.onDismiss - Called for Escape or a tap on the scrim.
 * @param props.children - The sheet.
 */
export function ModalPortal({ label, onDismiss, children }: ModalPortalProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const pointerDownOnScrimRef = useRef(false);

    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        dialog?.showModal();
        // Removing an open dialog drops focus to the page. Closing it first returns it to the opener.
        return () => dialog?.close();
    }, []);

    return (
        <>
            <style>{CLEAR_BACKDROP_CSS}</style>
            <dialog
                ref={dialogRef}
                data-sheet-modal=""
                aria-label={label}
                onCancel={(event) => {
                    event.preventDefault();
                    onDismiss();
                }}
                onPointerDown={(event) => {
                    pointerDownOnScrimRef.current = event.target === event.currentTarget;
                }}
                // Only dismiss when the gesture both starts and finishes on the scrim, not a drag out of the sheet.
                onClick={(event) => {
                    const startedOnScrim = pointerDownOnScrimRef.current;
                    pointerDownOnScrimRef.current = false;
                    if (startedOnScrim && event.target === event.currentTarget) onDismiss();
                }}
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    boxSizing: 'border-box',
                    width: '100%',
                    height: '100%',
                    maxWidth: 'none',
                    maxHeight: 'none',
                    margin: 0,
                    padding: 0,
                    border: 0,
                    background: colors.scrim,
                }}
            >
                {children}
            </dialog>
        </>
    );
}
