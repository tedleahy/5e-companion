import { useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { BottomSheet, BottomSheetSurface } from './bottom-sheet';
import { mockContainerWebEnv } from './sheet-containers/web-test-env';

const SAFE_METRICS = {
    frame: { x: 0, y: 0, width: 390, height: 812 },
    insets: { top: 24, left: 0, right: 0, bottom: 48 },
};

function renderWithInsets(ui: React.ReactElement) {
    return render(<SafeAreaProvider initialMetrics={SAFE_METRICS}>{ui}</SafeAreaProvider>);
}

beforeEach(() => setWindow({ width: 390, height: 812, fontScale: 1 }));

describe('BottomSheet', () => {
    it('renders nothing while closed', async () => {
        await renderWithInsets(
            <BottomSheet open={false} onClose={jest.fn()} title="Status" testID="sheet-dialog">
                <Text>Body copy</Text>
            </BottomSheet>,
        );

        expect(screen.queryByTestId('sheet-dialog')).toBeNull();
    });

    it('draws the static modal sheet with safe-area padding and pinned footer/Close outside ScrollView', async () => {
        const onClose = jest.fn();
        await renderWithInsets(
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

        const surfaceStyle = StyleSheet.flatten(dialog.props.style);

        expect(surfaceStyle.backgroundColor).toBe(colors.card);

        expect(surfaceStyle.borderTopWidth).toBe(2);

        expect(surfaceStyle.borderTopColor).toBe(colors.structural);

        expect(surfaceStyle.boxShadow).toBe(`0 -5px 0 ${colors.accent}`);

        // Bottom safe-area inset (48) is added to the 18pt bottom padding so Close clears Android nav bar.
        expect(surfaceStyle.paddingBottom).toBe(18 + 48);

        const body = screen.getByTestId('bottom-sheet-body');

        expect(StyleSheet.flatten(body.props.contentContainerStyle).paddingBottom).toBe(4);

        // Footer and Close are pinned outside the ScrollView body.
        expect(within(body).queryByText('Apply status')).toBeNull();

        expect(within(body).queryByRole('button', { name: 'Close' })).toBeNull();

        expect(screen.getByText('Apply status')).toBeOnTheScreen();

        expect(screen.getByText('Brenna Duskhollow')).toBeOnTheScreen();

        const overlay = screen.getByTestId('bottom-sheet-overlay');

        expect(StyleSheet.flatten(overlay.props.style).paddingTop).toBe(96);

        await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on scrim press and Android Back (Modal onRequestClose)', async () => {
        const onClose = jest.fn();
        await renderWithInsets(
            <BottomSheet open onClose={onClose} title="Hit points">
                <Text>Heal 4</Text>
            </BottomSheet>,
        );

        await fireEvent.press(
            screen.getByTestId('bottom-sheet-scrim', { includeHiddenElements: true }),
        );

        expect(onClose).toHaveBeenCalledTimes(1);

        screen.getByTestId('bottom-sheet-modal').props.onRequestClose();

        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it('marks background inert, traps Tab, recovers from child-state removal, and returns focus without returnFocusTo', async () => {
        const env = mockContainerWebEnv();

        /** Child owning its own state, modeling "Remove Poisoned" inside Status. */
        function SelfRemovingChild() {
            const [shown, setShown] = useState(true);
            return shown ? (
                <Pressable testID="remove-self" role="button" onPress={() => setShown(false)}>
                    <Text>Remove Poisoned</Text>
                </Pressable>
            ) : (
                <Text>Removed</Text>
            );
        }

        function Harness() {
            const [open, setOpen] = useState(false);

            return (
                <View>
                    <Pressable testID="sheet-opener" role="button" onPress={() => setOpen(true)}>
                        <Text>Open</Text>
                    </Pressable>
                    <BottomSheet
                        open={open}
                        onClose={() => setOpen(false)}
                        title="Status"
                        testID="sheet-dialog"
                    >
                        <SelfRemovingChild />
                    </BottomSheet>
                </View>
            );
        }

        try {
            await renderWithInsets(<Harness />);
            env.focusControl('[data-testid="sheet-opener"]');

            await fireEvent.press(screen.getByTestId('sheet-opener'));

            // Marks background sibling inert and moves focus inside the modal.
            expect(env.pageSibling.inert).toBe(true);

            expect(env.focusedAttribute('data-testid')).toBe('remove-self');

            // Traps Tab forward from Close back to the first control, and Shift+Tab back to Close.
            env.focusControl('[role="button"][aria-label="Close"]');
            const forwardTab = env.pressKey('Tab');

            expect(forwardTab.preventDefault).toHaveBeenCalledTimes(1);

            expect(env.focusedAttribute('data-testid')).toBe('remove-self');

            const backTab = env.pressKey('Tab', { shiftKey: true });

            expect(backTab.preventDefault).toHaveBeenCalledTimes(1);

            expect(env.focusedAttribute('aria-label')).toBe('Close');

            // Child removing its own focused button keeps focus inside the sheet instead of dropping to body.
            env.focusControl('[data-testid="remove-self"]');
            await fireEvent.press(screen.getByTestId('remove-self'));

            expect(env.focusedAttribute('aria-label')).toBe('Close');

            // Escape closes, clears inert BEFORE focusing, and returns focus to opener with no returnFocusTo prop.
            let escapeEvent!: ReturnType<typeof env.pressKey>;
            await act(async () => {
                escapeEvent = env.pressKey('Escape');
            });

            expect(escapeEvent.preventDefault).toHaveBeenCalledTimes(1);

            expect(screen.queryByTestId('sheet-dialog')).toBeNull();

            expect(env.pageSibling.inert).toBe(false);

            expect(env.focusedAttribute('data-testid')).toBe('sheet-opener');
        } finally {
            env.restore();
        }
    });

    it('renders BottomSheetSurface without a dialog role and with fallback title', async () => {
        const onClose = jest.fn();
        await renderWithInsets(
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
        const env = mockContainerWebEnv();
        try {
            await renderWithInsets(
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
            env.restore();
        }
    });
});
