import { use, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { colors } from '@/theme';

import { useReturnFocus } from './focus';
import { ModalPortal } from './modal-portal';
import { SurfacePage, type SurfaceFooter } from './surface-page';

type PushedScreenProps = {
    onClose: () => void;
    title: string;
    subtitle?: string;
    headerExtra?: ReactNode;
    returnFocusTo?: RefObject<ViewInstance | null>;
    footer?: SurfaceFooter;
    children: ReactNode;
};

/**
 * A screen over the whole of a phone's sheet, which stays as it was underneath. Back, Escape and
 * Android Back close it. It isn't a route, so that turning the phone can make it a side panel without
 * losing what's in it.
 *
 * @param props.onClose - Called when the player goes back.
 * @param props.title - The heading, and the dialog's name for screen readers.
 * @param props.subtitle - The character's name, under the title.
 * @param props.headerExtra - An extra header control, such as Rest's short and long switch.
 * @param props.returnFocusTo - What gets focus when it closes, if the browser can't find the opener.
 * @param props.footer - The action pinned at the bottom, or a function that gets what closes the screen.
 * @param props.children - The scrolling body.
 */
export function PushedScreen({ onClose, returnFocusTo, ...page }: PushedScreenProps) {
    const dismiss = useReturnFocus(returnFocusTo, onClose);
    // Read here because the native modal's window has no safe area provider.
    const insets = use(SafeAreaInsetsContext);

    return (
        <ModalPortal label={page.title} onDismiss={dismiss}>
            <View
                testID="pushed-screen"
                style={[
                    styles.screen,
                    {
                        paddingTop: insets?.top,
                        paddingRight: insets?.right,
                        paddingBottom: insets?.bottom,
                        paddingLeft: insets?.left,
                    },
                ]}
            >
                <SurfacePage {...page} icon="back" closeLabel="Back" dismiss={dismiss} />
            </View>
        </ModalPortal>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.paper },
});
