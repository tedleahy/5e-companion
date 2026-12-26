import { Component, type ReactNode, type RefObject } from 'react';
import { Platform, type ViewInstance } from 'react-native';

type FocusKeeperProps = {
    within: RefObject<ViewInstance | null>;
    onFocusRemoved: (element: Element) => void;
    children: ReactNode;
};

/**
 * Notices when rendering takes the element with keyboard focus off the page, which would drop focus
 * to the top of it. Only does anything on the web.
 *
 * It's a class because only `getSnapshotBeforeUpdate` runs before React changes the page. By the
 * time any effect of a component that stays has run, the browser has forgotten what had focus.
 *
 * @param props.within - The part of the page to watch.
 * @param props.onFocusRemoved - Called with the element, which is already off the page, so that
 *   focus can go to something else.
 */
export class FocusKeeper extends Component<FocusKeeperProps> {
    getSnapshotBeforeUpdate(): Element | null {
        const focused = Platform.OS === 'web' ? globalThis.document?.activeElement : null;
        const container = this.props.within.current as unknown as Element | null;
        return focused && container?.contains(focused) ? focused : null;
    }

    componentDidUpdate(_props: FocusKeeperProps, _state: unknown, focused: Element | null) {
        if (focused && !focused.isConnected) this.props.onFocusRemoved(focused);
    }

    render() {
        return this.props.children;
    }
}
