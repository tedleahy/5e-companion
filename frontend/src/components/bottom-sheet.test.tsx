import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomSheet } from './bottom-sheet';

const METRICS = {
    frame: { x: 0, y: 0, width: 390, height: 812 },
    insets: { top: 24, left: 0, right: 0, bottom: 48 },
};

async function renderSheet({ open = true } = {}) {
    const onClose = jest.fn();
    await render(
        <SafeAreaProvider initialMetrics={METRICS}>
            <BottomSheet
                open={open}
                onClose={onClose}
                title="Status"
                subtitle="Brenna Duskhollow"
                footer={<Text>Apply status</Text>}
            >
                <Text>Body copy</Text>
            </BottomSheet>
        </SafeAreaProvider>,
    );
    return onClose;
}

describe('BottomSheet', () => {
    it('renders nothing while closed', async () => {
        await renderSheet({ open: false });

        expect(screen.queryByLabelText('Status')).toBeNull();
    });

    it('is a modal dialog that keeps its footer and Close outside the scrolling body', async () => {
        await renderSheet();

        const dialog = screen.getByLabelText('Status');

        expect(dialog).toHaveProp('role', 'dialog');

        expect(dialog).toHaveProp('aria-modal', true);

        const body = within(screen.getByTestId('bottom-sheet-body'));

        expect(body.getByText('Body copy')).toBeOnTheScreen();

        expect(body.queryByText('Apply status')).toBeNull();

        expect(body.queryByRole('button', { name: 'Close' })).toBeNull();

        expect(screen.getByText('Brenna Duskhollow')).toBeOnTheScreen();
    });

    it('keeps Close clear of the system navigation bar', async () => {
        await renderSheet();

        const { paddingBottom } = StyleSheet.flatten(
            screen.getByTestId('bottom-sheet').props.style,
        );

        expect(paddingBottom).toBe(18 + 48);
    });

    it('closes for Close, the scrim and Android Back', async () => {
        const onClose = await renderSheet();

        await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

        expect(onClose).toHaveBeenCalledTimes(1);

        await fireEvent.press(screen.getByTestId('modal-scrim', { includeHiddenElements: true }));

        expect(onClose).toHaveBeenCalledTimes(2);

        await fireEvent(screen.getByLabelText('Status'), 'requestClose');

        expect(onClose).toHaveBeenCalledTimes(3);
    });
});
