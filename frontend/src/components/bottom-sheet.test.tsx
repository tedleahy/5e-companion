import { useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { BottomSheet, BottomSheetSurface } from './bottom-sheet';

beforeEach(() => setWindow({ width: 390, height: 812, fontScale: 1 }));

describe('BottomSheet', () => {
    it('renders nothing while closed', async () => {
        await render(
            <BottomSheet open={false} onClose={jest.fn()} title="Status" testID="sheet-dialog">
                <Text>Body copy</Text>
            </BottomSheet>,
        );

        expect(screen.queryByTestId('sheet-dialog')).toBeNull();
    });

    it('draws the static modal sheet with title, scrolling body, optional footer and Close', async () => {
        const onClose = jest.fn();
        await render(
            <BottomSheet
                open
                onClose={onClose}
                title="Status"
                subtitle="Brenna Duskhollow"
                testID="sheet-dialog"
                footer={<Text>Apply status</Text>}
            >
                <Text>Body copy</Text>
            </BottomSheet>,
        );

        const modal = screen.getByTestId('bottom-sheet-modal');

        expect(modal.props.animationType).toBe('none');

        expect(modal.props.transparent).toBe(true);

        const dialog = screen.getByTestId('sheet-dialog');

        expect(dialog).toHaveProp('role', 'dialog');

        expect(dialog).toHaveProp('aria-label', 'Status');

        expect(dialog).toHaveProp('aria-modal', true);

        expect(screen.getByText('Brenna Duskhollow')).toBeOnTheScreen();

        expect(screen.getByText('Body copy')).toBeOnTheScreen();

        expect(screen.getByText('Apply status')).toBeOnTheScreen();

        const surfaceStyle = StyleSheet.flatten(dialog.props.style);

        expect(surfaceStyle.backgroundColor).toBe(colors.card);

        expect(surfaceStyle.borderTopWidth).toBe(2);

        expect(surfaceStyle.borderTopColor).toBe(colors.structural);

        expect(surfaceStyle.boxShadow).toBe(`0 -5px 0 ${colors.accent}`);

        const body = screen.getByTestId('bottom-sheet-body');

        expect(StyleSheet.flatten(body.props.contentContainerStyle).paddingBottom).toBe(4);

        const overlay = screen.getByTestId('bottom-sheet-overlay');

        expect(StyleSheet.flatten(overlay.props.style).paddingTop).toBe(96);

        await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on scrim press and Android Back (Modal onRequestClose)', async () => {
        const onClose = jest.fn();
        await render(
            <BottomSheet open onClose={onClose} title="Hit points">
                <Text>Heal 4</Text>
            </BottomSheet>,
        );

        await fireEvent.press(
            screen.getByTestId('bottom-sheet-scrim', { includeHiddenElements: true }),
        );

        expect(onClose).toHaveBeenCalledTimes(1);

        const modal = screen.getByTestId('bottom-sheet-modal');
        modal.props.onRequestClose();

        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it('moves focus in on web, closes on Escape, keeps focus when a child disappears, and returns focus', async () => {
        const page = mockWebPage();
        const listeners: Record<string, ((event: unknown) => void)[]> = {};
        const doc = globalThis.document as unknown as {
            addEventListener: (type: string, fn: (event: unknown) => void) => void;
            removeEventListener: (type: string, fn: (event: unknown) => void) => void;
        };
        doc.addEventListener = (type, fn) => {
            listeners[type] = [...(listeners[type] ?? []), fn];
        };
        doc.removeEventListener = (type, fn) => {
            listeners[type] = (listeners[type] ?? []).filter((entry) => entry !== fn);
        };

        function Harness() {
            const [open, setOpen] = useState(false);
            const [showExtra, setShowExtra] = useState(true);
            const openerRef = useRef<ViewInstance>(null);

            return (
                <View>
                    <Pressable
                        ref={openerRef}
                        testID="sheet-opener"
                        role="button"
                        onPress={() => setOpen(true)}
                    >
                        <Text>Open</Text>
                    </Pressable>
                    <BottomSheet
                        open={open}
                        onClose={() => setOpen(false)}
                        title="Status"
                        testID="sheet-dialog"
                        returnFocusTo={openerRef}
                    >
                        {showExtra && (
                            <Pressable
                                testID="extra-action"
                                role="button"
                                onPress={() => setShowExtra(false)}
                            >
                                <Text>Remove me</Text>
                            </Pressable>
                        )}
                    </BottomSheet>
                </View>
            );
        }

        try {
            await render(<Harness />);
            page.focusOn('[data-testid="sheet-opener"]');

            await fireEvent.press(screen.getByTestId('sheet-opener'));

            expect(screen.getByTestId('sheet-dialog')).toBeOnTheScreen();

            expect(page.focus).toHaveBeenCalled();

            // Removing the focused control inside keeps focus inside the sheet.
            page.focusOn('[data-testid="extra-action"]');
            const focusCallsBefore = page.focus.mock.calls.length;
            await fireEvent.press(screen.getByTestId('extra-action'));

            expect(page.focus.mock.calls.length).toBeGreaterThan(focusCallsBefore);

            // Escape closes the sheet and returns focus to the opener.
            const escapeEvent = {
                key: 'Escape',
                preventDefault: jest.fn(),
                stopPropagation: jest.fn(),
            };
            await act(async () => {
                for (const listener of listeners.keydown ?? []) listener(escapeEvent);
            });

            expect(escapeEvent.preventDefault).toHaveBeenCalledTimes(1);

            expect(screen.queryByTestId('sheet-dialog')).toBeNull();

            expect(page.focusedAttribute('data-testid')).toBe('sheet-opener');
        } finally {
            page.restore();
        }
    });

    it('renders BottomSheetSurface without a dialog role and with fallback title', async () => {
        const onClose = jest.fn();
        await render(
            <BottomSheetSurface title="Spend 2 hit dice" onClose={onClose}>
                <Text>Dice body</Text>
            </BottomSheetSurface>,
        );

        expect(screen.getByText('Spend 2 hit dice')).toBeOnTheScreen();

        expect(screen.getByText('Dice body')).toBeOnTheScreen();

        expect(screen.queryByLabelText('Spend 2 hit dice')).toBeNull();

        await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('makes an overflowing body keyboard-focusable on web and leaves a short body out of tab order', async () => {
        const page = mockWebPage();
        try {
            await render(
                <BottomSheetSurface title="Status" subtitle="Mudge Tealeaf">
                    <Text>Long list</Text>
                </BottomSheetSurface>,
            );

            const body = screen.getByTestId('bottom-sheet-body');

            expect(body.props.tabIndex).toBeUndefined();

            await fireEvent(body, 'layout', { nativeEvent: { layout: { height: 200 } } });
            await fireEvent(body, 'contentSizeChange', 300, 420);

            expect(screen.getByTestId('bottom-sheet-body').props.tabIndex).toBe(0);

            await fireEvent(body, 'contentSizeChange', 300, 150);

            expect(screen.getByTestId('bottom-sheet-body').props.tabIndex).toBeUndefined();
        } finally {
            page.restore();
        }
    });
});
