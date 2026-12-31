import { useEffect, useEffectEvent, useRef, type ReactNode, type RefObject } from 'react';
import {
    BackHandler,
    Platform,
    StyleSheet,
    View,
    type ViewInstance,
    type ViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { HeadingLevel } from '@/components/heading';
import { colors } from '@/theme';

import { focusView, useReturnFocus } from './sheet-containers/focus';
import { SurfacePage, type SurfaceFooter } from './sheet-containers/surface-page';

/**
 * Props for a view that keep its controls out of reach while a `SidePanel` covers them. Its contents
 * stay mounted. On native it takes no space meanwhile, so put it inside whatever has to keep its size.
 *
 * @param covered - Whether a side panel is over it.
 */
export function coveredProps(covered: boolean): ViewProps {
    // The browser would lose the column's scroll position with `display: none`.
    if (Platform.OS === 'web') return { inert: covered } as ViewProps;
    return { style: covered && styles.covered };
}

type SidePanelProps = {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    headerExtra?: ReactNode;
    closeLabel?: string;
    headingLevel?: HeadingLevel;
    width: number;
    topOffset?: number;
    endInset?: number;
    covered?: boolean;
    aboveKeyboard?: boolean;
    returnFocusTo: RefObject<ViewInstance | null>;
    footer?: SurfaceFooter;
    children: ReactNode;
};

/**
 * Side panel over the last column from 720 points. It isn't modal, so the other columns stay in use.
 * Give each logical panel its own `key`, so that replacing one moves focus into the next.
 *
 * @param props.open - Whether the panel is open.
 * @param props.onClose - Called when the player closes the panel.
 * @param props.title - The heading, and the dialog's name for screen readers.
 * @param props.subtitle - The character's name under the title, dropped in short windows.
 * @param props.headerExtra - An extra header control, such as Rest's short and long switch.
 * @param props.closeLabel - The Close button's name. Defaults to `'Close'`.
 * @param props.headingLevel - The heading's level. Defaults to 2.
 * @param props.width - How far the panel reaches from the right of its container, in points.
 * @param props.topOffset - Space left above the panel, in points. Defaults to 0.
 * @param props.endInset - Space to keep clear at the right of its contents, in points. Defaults to 0.
 * @param props.covered - Whether another panel is over this one, which can't be reached then. Defaults
 *   to false.
 * @param props.aboveKeyboard - Whether its parent already ends above the keyboard. The bottom safe area,
 *   which grows by the keyboard on Android, is left out then. Defaults to false.
 * @param props.returnFocusTo - What gets focus when the panel closes, usually its opener.
 * @param props.footer - An action row pinned below the body, or a render function receiving `dismiss`.
 * @param props.children - The scrolling body.
 */
export function SidePanel({ open, ...props }: SidePanelProps) {
    return open ? <OpenSidePanel {...props} /> : null;
}

function OpenSidePanel({
    onClose,
    closeLabel = 'Close',
    width,
    topOffset = 0,
    covered = false,
    aboveKeyboard = false,
    returnFocusTo,
    ...page
}: Omit<SidePanelProps, 'open'>) {
    const closeRef = useRef<ViewInstance>(null);
    const dismiss = useReturnFocus(returnFocusTo, onClose);
    const handleBack = useEffectEvent(() => {
        dismiss();
        return true;
    });

    useEffect(() => {
        focusView(closeRef.current);
        if (Platform.OS !== 'android') return;
        const back = BackHandler.addEventListener('hardwareBackPress', () => handleBack());
        return () => back.remove();
    }, []);

    const handleKeyDown = (event: { key: string; defaultPrevented: boolean }) => {
        if (event.key === 'Escape' && !event.defaultPrevented) dismiss();
    };
    // React Native Web's TextInput stops its key events from bubbling to the handler above.
    const handleFieldKeyDown = (event: { key: string; target: { tagName?: string } }) => {
        if (event.key === 'Escape' && /^(INPUT|TEXTAREA)$/.test(event.target.tagName ?? ''))
            dismiss();
    };
    const { style: coveredStyle, ...coveredWebProps } = coveredProps(covered);

    return (
        <View
            role="dialog"
            aria-label={page.title}
            style={[styles.frame, { width, top: topOffset }, coveredStyle]}
            {...coveredWebProps}
            {...(Platform.OS === 'web' &&
                ({
                    tabIndex: -1,
                    onKeyDown: handleKeyDown,
                    onKeyDownCapture: handleFieldKeyDown,
                } as object))}
        >
            <SurfacePage
                {...page}
                icon="close"
                closeLabel={closeLabel}
                closeRef={closeRef}
                dismiss={dismiss}
            />
            <SafeAreaView
                testID="panel-bottom-inset"
                edges={aboveKeyboard ? [] : ['bottom']}
                style={styles.safeBottom}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    covered: { display: 'none' },
    frame: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        zIndex: 4,
        backgroundColor: colors.paper,
        borderLeftWidth: 2,
        borderLeftColor: colors.structural,
        boxShadow: `-5px 0 0 ${colors.accent}`,
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    safeBottom: { backgroundColor: colors.paper },
});
