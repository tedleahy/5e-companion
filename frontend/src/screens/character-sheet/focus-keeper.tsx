import { Component, type ReactNode, type RefObject } from 'react';
import { Platform, useWindowDimensions, type ScaledSize, type ViewInstance } from 'react-native';

type FocusKeeperProps = {
    within: RefObject<ViewInstance | null>;
    onFocusRemoved: (element: Element) => void;
    children: ReactNode;
};

/**
 * Notices when rendering takes the element with keyboard focus off the page, which would drop focus
 * to the top of it. Only does anything on the web.
 *
 * It sees changes that come from its parent or from the window's size. Something inside that removes
 * a control for its own reasons has to look after focus itself.
 *
 * @param props.within - The part of the page to watch.
 * @param props.onFocusRemoved - Called with the element, which is already off the page, so that
 *   focus can go to something else.
 * @param props.children - What to render, which should all be inside `within`.
 */
export function FocusKeeper(props: FocusKeeperProps) {
    // The wide plate changes with the window's height by itself, without the sheet rendering.
    // Passing the size on makes the watcher update along with it.
    const windowSize = useWindowDimensions();
    return <RemovalWatcher {...props} windowSize={windowSize} />;
}

/**
 * The part of `FocusKeeper` that looks at the page. It's a class because only
 * `getSnapshotBeforeUpdate` runs before React changes the page. By the time any effect of a
 * component that stays has run, the browser has forgotten what had focus.
 */
class RemovalWatcher extends Component<FocusKeeperProps & { windowSize: ScaledSize }> {
    getSnapshotBeforeUpdate(): Element | null {
        const focused = Platform.OS === 'web' ? globalThis.document?.activeElement : null;
        const container = this.props.within.current as unknown as Element | null;
        return focused && container?.contains(focused) ? focused : null;
    }

    componentDidUpdate(_props: unknown, _state: unknown, focused: Element | null) {
        if (focused && !focused.isConnected) this.props.onFocusRemoved(focused);
    }

    render() {
        return this.props.children;
    }
}
