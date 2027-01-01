import { use, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, type ViewInstance } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { SidePanel } from '@/components/side-panel';
import { useBreakpoint } from '@/hooks/use-breakpoint';

import { PushedScreen } from './pushed-screen';
import { ModalTurnContext, SurfaceContext } from './surface-context';
import type { SurfaceFooter } from './surface-page';
import { ScrollPlaceContext } from './use-scroll-place';

type SheetSurfaceProps = {
    phone: 'sheet' | 'push';
    title: string;
    subtitle: string;
    headerExtra?: ReactNode;
    footer?: SurfaceFooter;
    nested?: ReactNode;
    returnFocusTo?: RefObject<ViewInstance | null>;
    onClose: () => void;
    children: ReactNode;
};

/**
 * The container for a pad on the character sheet: a bottom sheet or a push below 720 points wide, and
 * a side panel from there. Crossing 720 swaps the container and remounts what's in it, so keep what
 * the player enters in the component that renders this. It opens as far down as it was.
 *
 * @param props.phone - Which container a phone gets. A push has room for `headerExtra`.
 * @param props.title - The heading, and the dialog's name for screen readers.
 * @param props.subtitle - The character's name.
 * @param props.headerExtra - An extra header control, such as Rest's short and long switch. A bottom
 *   sheet has no header to put it in.
 * @param props.footer - An action that stays at the bottom. Give it a function to close the surface
 *   with what it's passed, which also returns focus.
 * @param props.nested - Another pad this one has opened, such as a roll over Rest. It covers this one,
 *   which stays as it is underneath. Crossing 720 on iOS remounts the nested pad, so keep what the
 *   player enters there in the pad that opened it.
 * @param props.returnFocusTo - What gets focus on closing. Defaults to the control that opened the
 *   sheet's surface. A nested pad needs its own opener here.
 * @param props.onClose - Called when the player closes it.
 * @param props.children - The scrolling body.
 */
export function SheetSurface({
    phone,
    nested,
    headerExtra,
    returnFocusTo,
    children,
    ...shared
}: SheetSurfaceProps) {
    const { panel, returnFocusTo: opener } = use(SurfaceContext);
    const props = { ...shared, returnFocusTo: returnFocusTo ?? opener };
    const wide = useBreakpoint() !== 'phone';
    const { canShow } = use(ModalTurnContext);
    const [isShown, setIsShown] = useState(false);
    const scrollPlace = useRef(0);
    // iOS can only present a modal from inside the one that's open. Elsewhere it goes alongside, which
    // keeps it mounted across 720 points.
    const isInside = Platform.OS === 'ios' && !wide;
    const nestedPad = <ModalTurnContext value={{ canShow: isShown }}>{nested}</ModalTurnContext>;
    const body = (
        <>
            {children}
            {isInside && nestedPad}
        </>
    );

    return (
        <ScrollPlaceContext value={scrollPlace}>
            <ModalTurnContext value={{ canShow, onShownChange: setIsShown }}>
                {wide ? (
                    <SidePanel
                        open
                        {...props}
                        headerExtra={headerExtra}
                        width={panel.width}
                        topOffset={panel.top}
                        endInset={panel.endInset}
                        aboveKeyboard={panel.aboveKeyboard}
                        covered={Boolean(nested)}
                    >
                        {body}
                    </SidePanel>
                ) : phone === 'push' ? (
                    <PushedScreen {...props} headerExtra={headerExtra}>
                        {body}
                    </PushedScreen>
                ) : (
                    <BottomSheet open {...props}>
                        {body}
                    </BottomSheet>
                )}
            </ModalTurnContext>
            {!isInside && nestedPad}
        </ScrollPlaceContext>
    );
}
