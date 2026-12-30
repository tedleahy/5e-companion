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

import { mockWebPage, type WebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import { coveredProps, SidePanel, useSidePanelDismiss } from './side-panel';

function BodyDismissAction() {
    const dismiss = useSidePanelDismiss();
    return <Pressable testID="body-action" onPress={() => dismiss?.()} />;
}

/** Two controls that open panels, and a tab that closes them. */
function Sheet() {
    const [active, setActive] = useState<string | null>(null);
    const openerRef = useRef<ViewInstance>(null);
    const openers = useRef<Record<string, ViewInstance | null>>({});

    return (
        <View>
            {['Status', 'Rest'].map((name) => (
                <Pressable
                    key={name}
                    ref={(node) => {
                        openers.current[name] = node;
                    }}
                    testID={`open-${name}`}
                    onPress={() => {
                        openerRef.current = openers.current[name];
                        setActive(name);
                    }}
                />
            ))}
            <Pressable testID="tab" onPress={() => setActive(null)} />
            <SidePanel
                key={active}
                open={active !== null}
                onClose={() => setActive(null)}
                title={active ?? ''}
                subtitle="Vesper Quill"
                returnFocusTo={openerRef}
                headerExtra={<Text>Short / Long</Text>}
                footer={(dismiss) => <Pressable testID="footer" onPress={dismiss} />}
            >
                <Text>Body</Text>
                <BodyDismissAction />
            </SidePanel>
        </View>
    );
}

const open = async (name: string) => fireEvent.press(screen.getByTestId(`open-${name}`));

beforeEach(() => setWindow({ width: 1440, height: 900, fontScale: 1 }));

describe('SidePanel', () => {
    it.each([
        [1440, 484],
        [1280, 430],
        [1024, '50%'],
    ])('covers the last column of a %s-wide window', async (width, expected) => {
        await setWindow({ width, height: 900 });
        await render(<Sheet />);
        await open('Rest');

        const panel = screen.getByLabelText('Rest');

        expect(StyleSheet.flatten(panel.props.style).width).toBe(expected);

        expect(panel.props['aria-modal']).toBeUndefined();
    });

    it('keeps its footer outside the scrolling body', async () => {
        await render(<Sheet />);
        await open('Rest');

        expect(within(screen.getByTestId('side-panel-body')).queryByTestId('footer')).toBeNull();

        expect(screen.getByTestId('footer')).toBeOnTheScreen();
    });

    it('drops the subtitle and puts the extra control beside the title in a short window', async () => {
        await render(<Sheet />);
        await open('Rest');

        expect(screen.getByText('Vesper Quill')).toBeOnTheScreen();

        await setWindow({ width: 844, height: 390 });

        expect(screen.queryByText('Vesper Quill')).toBeNull();

        expect(screen.getByTestId('side-panel-header')).toHaveStyle({ flexDirection: 'row' });
    });

    describe('on the web', () => {
        let page: WebPage;
        beforeEach(() => {
            page = mockWebPage();
        });
        afterEach(() => page.restore());

        const openWithKeyboard = async (name: string) => {
            page.focusOn(`[data-testid="open-${name}"]`);
            await open(name);
        };

        it('takes focus, and gives it back for Escape and for an action inside', async () => {
            // React Native Web logs an error for every use of this.
            const back = jest.spyOn(BackHandler, 'addEventListener');
            await render(<Sheet />);
            await openWithKeyboard('Rest');

            expect(page.focusedAttribute('aria-label')).toBe('Close');

            expect(back).not.toHaveBeenCalled();

            back.mockRestore();
            await fireEvent(screen.getByLabelText('Rest'), 'keyDown', { key: 'Escape' });

            expect(screen.queryByLabelText('Rest')).toBeNull();

            expect(page.focusedAttribute('data-testid')).toBe('open-Rest');

            await openWithKeyboard('Rest');
            page.focusOn('[data-testid="footer"]');
            await fireEvent.press(screen.getByTestId('footer'));

            expect(page.focusedAttribute('data-testid')).toBe('open-Rest');
        });

        it('leaves Escape to a control inside that has used it', async () => {
            await render(<Sheet />);
            await open('Rest');
            await fireEvent(screen.getByLabelText('Rest'), 'keyDown', {
                key: 'Escape',
                defaultPrevented: true,
            });

            expect(screen.getByLabelText('Rest')).toBeOnTheScreen();
        });

        it('leaves focus on a tab that closes it', async () => {
            await render(<Sheet />);
            await openWithKeyboard('Rest');
            page.focusOn('[data-testid="tab"]');
            await fireEvent.press(screen.getByTestId('tab'));

            expect(page.focusedAttribute('data-testid')).toBe('tab');
        });

        it('moves focus into a panel that replaces it, then back to the newer opener', async () => {
            await render(<Sheet />);
            await openWithKeyboard('Status');
            await openWithKeyboard('Rest');

            expect(page.focusedAttribute('aria-label')).toBe('Close');

            await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

            expect(page.focusedAttribute('data-testid')).toBe('open-Rest');
        });
    });

    it('moves screen reader focus in on Android, and back for Back and footer actions but not for a tab', async () => {
        const platform = jest.replaceProperty(Platform, 'OS', 'android');
        const frame = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => {
            run(0);
            return 1;
        });
        const focus = jest
            .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
            .mockImplementation(() => {});
        const back = jest.spyOn(BackHandler, 'addEventListener');
        const focused = () => (focus.mock.lastCall?.[0] as { props?: any } | undefined)?.props;

        try {
            await render(<Sheet />);
            await open('Rest');

            expect(focused()?.accessibilityLabel ?? focused()?.['aria-label']).toBe('Close');

            await act(async () => {
                (back.mock.lastCall?.[1] as () => void)();
            });

            expect(screen.queryByLabelText('Rest')).toBeNull();

            expect(focused()?.testID).toBe('open-Rest');

            await open('Rest');
            focus.mockClear();
            await fireEvent.press(screen.getByTestId('footer'));

            expect(screen.queryByLabelText('Rest')).toBeNull();

            expect(focused()?.testID).toBe('open-Rest');

            await open('Rest');
            focus.mockClear();
            await fireEvent.press(screen.getByTestId('body-action'));

            expect(screen.queryByLabelText('Rest')).toBeNull();

            expect(focused()?.testID).toBe('open-Rest');

            await open('Rest');
            focus.mockClear();
            await fireEvent.press(screen.getByTestId('tab'));

            expect(focus).not.toHaveBeenCalled();
        } finally {
            for (const mock of [frame, focus, back]) mock.mockRestore();
            platform.restore();
        }
    });
});

describe('coveredProps', () => {
    it('hides a covered column on native and makes it inert on the web', () => {
        expect(coveredProps(true)).toEqual({ style: { display: 'none' } });

        const platform = jest.replaceProperty(Platform, 'OS', 'web');

        expect(coveredProps(true)).toEqual({ inert: true });

        platform.restore();
    });
});
