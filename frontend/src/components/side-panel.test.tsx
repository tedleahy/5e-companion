import { useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
    BackHandler,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
    type ViewInstance,
} from 'react-native';

import { mockWebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { coveredAreaProps, SidePanel } from './side-panel';

beforeEach(() => setWindow({ width: 1440, height: 900, fontScale: 1 }));

describe('SidePanel', () => {
    it('renders nothing while closed', async () => {
        await render(
            <SidePanel open={false} onClose={jest.fn()} title="Rest" testID="panel-dialog">
                <Text>Body</Text>
            </SidePanel>,
        );

        expect(screen.queryByTestId('panel-dialog')).toBeNull();
    });

    it.each([
        [1440, 484],
        [1280, 430],
        [1024, '50%'],
        [820, '50%'],
    ])('sizes to %s-wide window with width %s', async (windowWidth, expectedWidth) => {
        await setWindow({ width: windowWidth, height: 900 });
        await render(
            <SidePanel
                open
                onClose={jest.fn()}
                title="Status"
                subtitle="Brenna Duskhollow"
                testID="panel-dialog"
            >
                <Text>Body</Text>
            </SidePanel>,
        );

        const dialog = screen.getByTestId('panel-dialog');

        expect(dialog).toHaveProp('role', 'dialog');

        expect(dialog).toHaveProp('aria-label', 'Status');

        expect(dialog.props['aria-modal']).toBeUndefined();

        const style = StyleSheet.flatten(dialog.props.style);

        expect(style.width).toBe(expectedWidth);

        expect(style.borderLeftWidth).toBe(2);

        expect(style.borderLeftColor).toBe(colors.structural);

        expect(style.boxShadow).toBe(`-5px 0 0 ${colors.accent}`);
    });

    it('renders header, Close button, scrolling body, optional footer, and honors overrides', async () => {
        const onClose = jest.fn();
        await render(
            <SidePanel
                open
                onClose={onClose}
                title="Rest"
                subtitle="Vesper Quill"
                closeLabel="Close rest"
                headingLevel={3}
                width={500}
                topOffset={60}
                testID="panel-dialog"
                headerExtra={<Text>Short / Long</Text>}
                footer={<Text>Take a short rest</Text>}
            >
                <Text>Spend hit dice</Text>
            </SidePanel>,
        );

        const dialog = screen.getByTestId('panel-dialog');
        const style = StyleSheet.flatten(dialog.props.style);

        expect(style.width).toBe(500);

        expect(style.top).toBe(60);

        expect(screen.getByRole('heading', { name: 'Rest' })).toHaveProp('aria-level', 3);

        expect(screen.getByText('Vesper Quill')).toBeOnTheScreen();

        expect(screen.getByText('Short / Long')).toBeOnTheScreen();

        expect(screen.getByText('Spend hit dice')).toBeOnTheScreen();

        expect(screen.getByText('Take a short rest')).toBeOnTheScreen();

        expect(screen.getByTestId('paper-grid', { includeHiddenElements: true })).toBeOnTheScreen();

        await fireEvent.press(screen.getByRole('button', { name: 'Close rest' }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('collapses header to one row without subtitle below 480 tall', async () => {
        await setWindow({ width: 844, height: 390 });
        await render(
            <SidePanel
                open
                onClose={jest.fn()}
                title="Rest"
                subtitle="Brenna Duskhollow"
                headerExtra={<Text>Short / Long</Text>}
                footer={<Text>Take a short rest</Text>}
            >
                <Text>Body</Text>
            </SidePanel>,
        );

        expect(screen.queryByText('Brenna Duskhollow')).toBeNull();

        expect(screen.getByText('Short / Long')).toBeOnTheScreen();

        const footerStyle = StyleSheet.flatten(screen.getByTestId('side-panel-footer').props.style);

        expect(footerStyle.paddingTop).toBe(8);
    });

    it('closes on Android hardware Back press while open and unsubscribes when closed', async () => {
        const platform = jest.replaceProperty(Platform, 'OS', 'android');
        const remove = jest.fn();
        let handler: ((...args: never[]) => boolean | null | undefined) | undefined;
        const addSpy = jest
            .spyOn(BackHandler, 'addEventListener')
            .mockImplementation((_event, cb) => {
                handler = cb as (...args: never[]) => boolean | null | undefined;
                return { remove };
            });

        try {
            const onClose = jest.fn();
            const { rerender } = await render(
                <SidePanel open onClose={onClose} title="Status">
                    <Text>Body</Text>
                </SidePanel>,
            );

            expect(addSpy).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));

            expect(handler?.()).toBe(true);

            expect(onClose).toHaveBeenCalledTimes(1);

            await rerender(
                <SidePanel open={false} onClose={onClose} title="Status">
                    <Text>Body</Text>
                </SidePanel>,
            );

            expect(remove).toHaveBeenCalledTimes(1);
        } finally {
            addSpy.mockRestore();
            platform.restore();
        }
    });

    it('returns native hiding props for covered columns', () => {
        expect(coveredAreaProps(true)).toEqual({
            pointerEvents: 'none',
            importantForAccessibility: 'no-hide-descendants',
            accessibilityElementsHidden: true,
            'aria-hidden': true,
            collapsable: false,
        });

        expect(coveredAreaProps(false)).toEqual({
            pointerEvents: 'auto',
            importantForAccessibility: 'auto',
            accessibilityElementsHidden: false,
            'aria-hidden': undefined,
            collapsable: false,
        });
    });

    it('marks coveredRefs inert on web, closes on Escape, and restores inert before returning focus', async () => {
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

        const coveredNode = { inert: false };
        let inertAtFocusReturn: boolean | undefined;

        function Harness() {
            const [open, setOpen] = useState(false);
            const openerRef = useRef<ViewInstance>(null);
            const coveredRef = useRef<ViewInstance>(coveredNode as unknown as ViewInstance);

            return (
                <View>
                    <Pressable
                        ref={openerRef}
                        testID="panel-opener"
                        role="button"
                        onPress={() => setOpen(true)}
                    >
                        <Text>Open panel</Text>
                    </Pressable>
                    <SidePanel
                        open={open}
                        onClose={() => setOpen(false)}
                        title="Status"
                        testID="panel-dialog"
                        coveredRefs={[coveredRef]}
                        returnFocusTo={openerRef}
                    >
                        <Text>Status body</Text>
                    </SidePanel>
                </View>
            );
        }

        try {
            await render(<Harness />);
            page.focusOn('[data-testid="panel-opener"]');
            const openerEl = globalThis.document.activeElement as unknown as { focus: jest.Mock };
            const originalFocus = openerEl.focus;
            openerEl.focus = jest.fn(() => {
                inertAtFocusReturn = coveredNode.inert;
                originalFocus.call(openerEl);
            });

            await fireEvent.press(screen.getByTestId('panel-opener'));

            expect(coveredNode.inert).toBe(true);

            // Escape inside an external input does not close the panel.
            const externalInput = { tagName: 'INPUT', isConnected: true };
            (globalThis.document as unknown as { activeElement: unknown }).activeElement =
                externalInput;
            const ignoredEscape = {
                key: 'Escape',
                defaultPrevented: false,
                preventDefault: jest.fn(),
            };
            await act(async () => {
                for (const listener of listeners.keydown ?? []) listener(ignoredEscape);
            });

            expect(screen.getByTestId('panel-dialog')).toBeOnTheScreen();

            // Escape normally closes the panel, clears inert first, and returns focus.
            page.blur();
            const escapeEvent = {
                key: 'Escape',
                defaultPrevented: false,
                preventDefault: jest.fn(),
            };
            await act(async () => {
                for (const listener of listeners.keydown ?? []) listener(escapeEvent);
            });

            expect(escapeEvent.preventDefault).toHaveBeenCalledTimes(1);

            expect(screen.queryByTestId('panel-dialog')).toBeNull();

            expect(coveredNode.inert).toBe(false);

            expect(inertAtFocusReturn).toBe(false);

            expect(openerEl.focus).toHaveBeenCalled();
        } finally {
            page.restore();
        }
    });

    it('makes an overflowing panel body keyboard-focusable on web', async () => {
        const page = mockWebPage();
        try {
            await render(
                <SidePanel open onClose={jest.fn()} title="Status" testID="panel-dialog">
                    <Text>Long list</Text>
                </SidePanel>,
            );

            const body = screen.getByTestId('side-panel-body');

            expect(body.props.tabIndex).toBeUndefined();

            await fireEvent(body, 'layout', { nativeEvent: { layout: { height: 240 } } });
            await fireEvent(body, 'contentSizeChange', 400, 600);

            expect(screen.getByTestId('side-panel-body').props.tabIndex).toBe(0);
        } finally {
            page.restore();
        }
    });
});
