import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ModalPortal } from './modal-portal.web';

jest.mock('react-dom', () => ({
    createPortal: (children: unknown) => children,
}));

describe('ModalPortal (web)', () => {
    it('mounts a fixed portal host into document.body and removes it on unmount', async () => {
        const appended: unknown[] = [];
        const removed = jest.fn();
        const fakeHost = {
            dataset: {} as Record<string, string>,
            style: {} as Record<string, string>,
            remove: removed,
        };
        const originalDocument = globalThis.document;
        Object.defineProperty(globalThis, 'document', {
            configurable: true,
            value: {
                body: {
                    appendChild: (node: unknown) => {
                        appended.push(node);
                        return node;
                    },
                },
                createElement: () => fakeHost,
            },
        });

        try {
            const { queryByText, unmount } = await render(
                <ModalPortal onRequestClose={jest.fn()}>
                    <Text>Inside portal</Text>
                </ModalPortal>,
            );

            expect(queryByText('Inside portal')).toBeOnTheScreen();

            expect(appended).toEqual([fakeHost]);

            expect(fakeHost.dataset.testid).toBe('bottom-sheet-portal');

            expect(fakeHost.style.position).toBe('fixed');

            await unmount();

            expect(removed).toHaveBeenCalledTimes(1);
        } finally {
            Object.defineProperty(globalThis, 'document', {
                configurable: true,
                value: originalDocument,
            });
        }
    });
});
