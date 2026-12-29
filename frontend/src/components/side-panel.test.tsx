import { useRef, useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import {
    AccessibilityInfo,
    BackHandler,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
    type ViewInstance,
} from 'react-native';

import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { mockContainerWebEnv } from './sheet-containers/web-test-env';
import { coveredAreaProps, coveredContentStyle, SidePanel } from './side-panel';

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

    it('renders header, Close button, pinned footer outside ScrollView, and honors overrides', async () => {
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

        const body = screen.getByTestId('side-panel-body');

        expect(within(body).getByText('Spend hit dice')).toBeOnTheScreen();

        expect(within(body).queryByText('Take a short rest')).toBeNull();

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

        const header = screen.getByTestId('side-panel-header');

        expect(StyleSheet.flatten(header.props.style).flexDirection).toBe('row');

        expect(screen.queryByText('Brenna Duskhollow')).toBeNull();

        expect(within(header).getByText('Short / Long')).toBeOnTheScreen();

        const footerStyle = StyleSheet.flatten(screen.getByTestId('side-panel-footer').props.style);

        expect(footerStyle.paddingTop).toBe(8);
    });

    it('moves native focus in on open, closes on Android Back, and returns focus on Back/Close', async () => {
        const platform = jest.replaceProperty(Platform, 'OS', 'android');
        const remove = jest.fn();
        let backHandler: ((...args: never[]) => boolean | null | undefined) | undefined;
        const addSpy = jest
            .spyOn(BackHandler, 'addEventListener')
            .mockImplementation((_event, cb) => {
                backHandler = cb as (...args: never[]) => boolean | null | undefined;
                return { remove };
            });
        let nextTag = 100;
        const nodeTags = new WeakMap<object, number>();
        const origCanonical = Object.getOwnPropertyDescriptor(View.prototype, 'canonical');
        Object.defineProperty(View.prototype, 'canonical', {
            configurable: true,
            get() {
                let tag = nodeTags.get(this);
                if (tag == null) {
                    tag = ++nextTag;
                    nodeTags.set(this, tag);
                }
                return { nativeTag: tag };
            },
        });
        const a11ySpy = jest
            .spyOn(AccessibilityInfo, 'setAccessibilityFocus')
            .mockImplementation(() => {});
        const rafSpy = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
            cb(0);
            return 1;
        });

        const openerFocus = jest.fn();
        const openerNativeProps = jest.fn();
        const viewFocusSpy = jest.fn();
        const origViewFocus = (View.prototype as unknown as { focus?: () => void }).focus;
        (View.prototype as unknown as { focus?: () => void }).focus = viewFocusSpy;

        function NativeHarness() {
            const [open, setOpen] = useState(false);
            const openerRef = useRef<ViewInstance>(null);

            return (
                <View>
                    <Pressable
                        ref={(node) => {
                            openerRef.current = node;
                            if (node) {
                                (node as unknown as { focus: jest.Mock }).focus = openerFocus;
                                (node as unknown as { setNativeProps: jest.Mock }).setNativeProps =
                                    openerNativeProps;
                            }
                        }}
                        testID="native-opener"
                        role="button"
                        onPress={() => setOpen(true)}
                    >
                        <Text>Open</Text>
                    </Pressable>
                    <Pressable
                        testID="native-external-close"
                        role="button"
                        onPress={() => setOpen(false)}
                    >
                        <Text>Other tab</Text>
                    </Pressable>
                    <SidePanel
                        open={open}
                        onClose={() => setOpen(false)}
                        title="Status"
                        returnFocusTo={openerRef}
                    >
                        <Text>Body</Text>
                    </SidePanel>
                </View>
            );
        }

        try {
            await render(<NativeHarness />);
            await fireEvent.press(screen.getByTestId('native-opener'));

            expect(addSpy).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));

            // Focus enters Close button for both hardware keyboard and screen reader.
            expect(viewFocusSpy).toHaveBeenCalledTimes(1);

            expect(a11ySpy).toHaveBeenCalledWith(101);

            let handled: boolean | null | undefined;
            await act(async () => {
                handled = backHandler?.();
            });

            expect(handled).toBe(true);

            expect(remove).toHaveBeenCalledTimes(1);

            expect(openerFocus).toHaveBeenCalledTimes(1);

            expect(openerNativeProps).toHaveBeenCalledWith({ hasTVPreferredFocus: true });

            expect(a11ySpy).toHaveBeenNthCalledWith(2, 102);

            // External close leaves native focus on whatever triggered it instead of returning to opener.
            openerFocus.mockClear();
            a11ySpy.mockClear();
            await fireEvent.press(screen.getByTestId('native-opener'));

            expect(a11ySpy).toHaveBeenCalledTimes(1);

            await fireEvent.press(screen.getByTestId('native-external-close'));

            expect(openerFocus).not.toHaveBeenCalled();

            expect(a11ySpy).toHaveBeenCalledTimes(1);
        } finally {
            (View.prototype as unknown as { focus?: () => void }).focus = origViewFocus;
            if (origCanonical) Object.defineProperty(View.prototype, 'canonical', origCanonical);
            else delete (View.prototype as unknown as Record<string, unknown>).canonical;
            rafSpy.mockRestore();
            a11ySpy.mockRestore();
            addSpy.mockRestore();
            platform.restore();
        }
    });

    it('returns native hiding props and display-none content style for covered columns', () => {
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

        expect(coveredContentStyle(true)).toEqual({ display: 'none' });

        expect(coveredContentStyle(false)).toBeUndefined();

        const web = jest.replaceProperty(Platform, 'OS', 'web');
        try {
            expect(coveredContentStyle(true)).toBeUndefined();
        } finally {
            web.restore();
        }
    });

    it('manages web focus entry, non-modal Tab, inert restore, Escape guards, child removal, external close and replacement', async () => {
        const env = mockContainerWebEnv();
        const coveredNode = { inert: false };
        let inertAtFocusReturn: boolean | undefined;

        function SelfRemovingChild() {
            const [shown, setShown] = useState(true);
            return shown ? (
                <Pressable testID="remove-condition" role="button" onPress={() => setShown(false)}>
                    <Text>Remove Poisoned</Text>
                </Pressable>
            ) : (
                <Text>Removed</Text>
            );
        }

        function Harness() {
            const [active, setActive] = useState<'status' | 'rest' | null>(null);
            const coveredRef = useRef<ViewInstance>(coveredNode as unknown as ViewInstance);

            return (
                <View>
                    <Pressable
                        testID="opener-status"
                        role="button"
                        onPress={() => setActive('status')}
                    >
                        <Text>Open status</Text>
                    </Pressable>
                    <Pressable testID="opener-rest" role="button" onPress={() => setActive('rest')}>
                        <Text>Open rest</Text>
                    </Pressable>
                    <Pressable testID="external-tab" role="tab" onPress={() => setActive(null)}>
                        <Text>Spells tab</Text>
                    </Pressable>
                    <SidePanel
                        key={active ?? 'closed'}
                        open={active !== null}
                        onClose={() => setActive(null)}
                        title={active === 'rest' ? 'Rest' : 'Status'}
                        closeLabel={active === 'rest' ? 'Close rest' : 'Close status'}
                        testID="panel-dialog"
                        coveredRefs={[coveredRef]}
                    >
                        <SelfRemovingChild />
                    </SidePanel>
                </View>
            );
        }

        try {
            await render(<Harness />);
            const firstOpener = env.focusControl('[data-testid="opener-status"]');
            const origFocus = firstOpener.focus!;
            firstOpener.focus = jest.fn((opts) => {
                inertAtFocusReturn = coveredNode.inert;
                origFocus.call(firstOpener, opts);
            });

            await fireEvent.press(screen.getByTestId('opener-status'));

            // Focus enters Close on open, covered column becomes inert, and Tab/Shift+Tab are NOT trapped at either boundary.
            expect(env.focusedAttribute('aria-label')).toBe('Close status');

            expect(coveredNode.inert).toBe(true);

            const backTabAtStart = env.pressKey('Tab', { shiftKey: true });

            expect(backTabAtStart.preventDefault).not.toHaveBeenCalled();

            env.focusControl('[data-testid="remove-condition"]');
            const forwardTabAtEnd = env.pressKey('Tab');

            expect(forwardTabAtEnd.preventDefault).not.toHaveBeenCalled();

            // Child removing its own focused control keeps focus inside the panel.
            await fireEvent.press(screen.getByTestId('remove-condition'));

            expect(env.focusedAttribute('aria-label')).toBe('Close status');

            // Deliberate move to neighbor is preserved even if panel content stays mounted.
            env.focusControl('[data-testid="external-tab"]');

            expect(env.focusedAttribute('data-testid')).toBe('external-tab');

            // Escape ignored when defaultPrevented, when panel is inert, or in an external input.
            const prevented = env.pressKey('Escape', { defaultPrevented: true });

            expect(prevented.preventDefault).not.toHaveBeenCalled();

            expect(screen.getByTestId('panel-dialog')).toBeOnTheScreen();

            env.setElementInert('[data-testid="panel-dialog"]', true);
            env.pressKey('Escape');

            expect(screen.getByTestId('panel-dialog')).toBeOnTheScreen();

            env.setElementInert('[data-testid="panel-dialog"]', false);
            (globalThis.document as unknown as { activeElement: unknown }).activeElement = {
                tagName: 'INPUT',
                isConnected: true,
            };
            env.pressKey('Escape');

            expect(screen.getByTestId('panel-dialog')).toBeOnTheScreen();

            // Escape closes, clears inert BEFORE focus returns, and returns to opener without returnFocusTo.
            env.focusControl('[aria-label="Close status"]');
            await act(async () => {
                env.pressKey('Escape');
            });

            expect(screen.queryByTestId('panel-dialog')).toBeNull();

            expect(coveredNode.inert).toBe(false);

            expect(inertAtFocusReturn).toBe(false);

            expect(env.focusedAttribute('data-testid')).toBe('opener-status');

            // External close (e.g. choosing a tab) leaves focus on that tab.
            await fireEvent.press(screen.getByTestId('opener-status'));
            env.focusControl('[data-testid="external-tab"]');
            await fireEvent.press(screen.getByTestId('external-tab'));

            expect(screen.queryByTestId('panel-dialog')).toBeNull();

            expect(env.focusedAttribute('data-testid')).toBe('external-tab');

            // Replacing panel contents from a second opener moves focus into the new panel and returns to it.
            env.focusControl('[data-testid="opener-status"]');
            await fireEvent.press(screen.getByTestId('opener-status'));
            env.focusControl('[data-testid="opener-rest"]');
            await fireEvent.press(screen.getByTestId('opener-rest'));

            expect(env.focusedAttribute('aria-label')).toBe('Close rest');

            await act(async () => {
                env.pressKey('Escape');
            });

            expect(env.focusedAttribute('data-testid')).toBe('opener-rest');
        } finally {
            env.restore();
        }
    });

    it('makes an overflowing panel body keyboard-focusable on web with an inset focus ring', async () => {
        const env = mockContainerWebEnv();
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

            const overflowingBody = screen.getByTestId('side-panel-body');

            expect(overflowingBody.props.tabIndex).toBe(0);

            await fireEvent(overflowingBody, 'focus', {
                currentTarget: { matches: (selector: string) => selector === ':focus-visible' },
            });

            const focusedStyle = StyleSheet.flatten(
                screen.getByTestId('side-panel-body').props.style,
            );

            expect(focusedStyle.outlineOffset).toBe(-4);

            expect(focusedStyle.outlineColor).toBe(colors.structural);
        } finally {
            env.restore();
        }
    });
});
