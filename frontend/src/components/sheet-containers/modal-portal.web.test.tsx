import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ModalPortal } from './modal-portal.web';

jest.mock('react-dom', () => ({
    createPortal: (children: unknown) => children,
}));

describe('ModalPortal (web)', () => {
    it('renders nothing while closed and mounts a portal host into document.body when open', async () => {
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
            const { queryByText, rerender, unmount } = await render(
                <ModalPortal visible={false} onRequestClose={jest.fn()}>
                    <Text>Inside portal</Text>
                </ModalPortal>,
            );

            expect(queryByText('Inside portal')).toBeNull();

            expect(appended).toHaveLength(0);

            await rerender(
                <ModalPortal visible onRequestClose={jest.fn()}>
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
