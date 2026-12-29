import {
    useCallback,
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useRef,
    useState,
    type RefObject,
} from 'react';
import {
    AccessibilityInfo,
    findNodeHandle,
    Platform,
    StyleSheet,
    type LayoutChangeEvent,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';

import { focusRings } from '@/components/focus-ring';
import { useFocusVisible } from '@/hooks/use-press-feedback';
import { colors } from '@/theme';

/** Selector matching controls that can take keyboard focus on the web. */
const FOCUSABLE_SELECTOR = 'button, a[href], input, textarea, select, [tabindex]';

/** Returns the web document when running on the web, or null on native platforms. */
export function getWebDocument(): Document | null {
    return Platform.OS === 'web' ? (globalThis.document ?? null) : null;
}

/**
 * Finds the visible, enabled, non-inert keyboard focus targets inside `root`, in DOM order.
 *
 * @param root - The dialog or panel container to search.
 */
export function focusableElementsIn(root: Element): HTMLElement[] {
    return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter((element) => {
        const html = element as HTMLElement & { disabled?: boolean };
        const tabbable =
            typeof html.tabIndex === 'number'
                ? html.tabIndex >= 0
                : element.getAttribute?.('role') === 'button';
        const enabled = !html.disabled && element.getAttribute?.('aria-disabled') !== 'true';
        const hiddenOrInert = Boolean(element.closest?.('[hidden],[inert]'));
        const visible =
            typeof element.getClientRects === 'function'
                ? element.getClientRects().length > 0
                : true;
        return tabbable && enabled && !hiddenOrInert && visible;
    }) as HTMLElement[];
}

/**
 * Marks each non-null element `inert` and returns a cleanup that restores every element's prior
 * `inert` state. Elements that were already inert stay inert after cleanup.
 *
 * @param elements - The DOM nodes to exclude from keyboard focus, screen readers, and pointer hits.
 */
export function setInert(elements: readonly (HTMLElement | null | undefined)[]): () => void {
    const records: { element: HTMLElement; wasInert: boolean }[] = [];
    const seen = new Set<HTMLElement>();

    for (const element of elements) {
        if (!element || seen.has(element)) continue;
        seen.add(element);
        records.push({ element, wasInert: Boolean(element.inert) });
        element.inert = true;
    }

    let restored = false;
    return () => {
        if (restored) return;
        restored = true;
        for (const { element, wasInert } of records) element.inert = wasInert;
    };
}

/**
 * Moves keyboard focus to the first focusable control inside `container`, or to `container` itself
 * when it has none, without scrolling the page.
 *
 * @param container - The dialog or panel container receiving focus.
 */
export function focusFirstIn(container: HTMLElement | null): void {
    if (!container) return;
    const [first] = focusableElementsIn(container);
    (first ?? container).focus?.({ preventScroll: true });
}

/**
 * Keeps `Tab` and `Shift+Tab` cycling inside a modal `container`.
 *
 * @param container - The modal dialog container.
 * @param activeElement - The currently focused element in the document.
 * @param event - The keydown event to inspect and intercept at the ends of the cycle.
 */
export function trapTabKey(
    container: HTMLElement,
    activeElement: Element | null,
    event: KeyboardEvent,
): void {
    if (event.key !== 'Tab') return;
    const list = focusableElementsIn(container);
    if (list.length === 0) {
        event.preventDefault();
        container.focus?.({ preventScroll: true });
        return;
    }

    const first = list[0];
    const last = list[list.length - 1];
    const inside = activeElement ? container.contains(activeElement) : false;
    if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus?.({ preventScroll: true });
        return;
    }
    if (event.shiftKey && (activeElement === first || activeElement === container)) {
        event.preventDefault();
        last.focus?.({ preventScroll: true });
    } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus?.({ preventScroll: true });
    }
}

/**
 * Returns keyboard focus to `target` when it is still in the document.
 *
 * @param target - The opener control to focus, or null when none was recorded.
 */
export function restoreFocus(target: HTMLElement | null | undefined): void {
    if (target?.isConnected) target.focus?.({ preventScroll: true });
}

function isTextInput(element: Element | null): boolean {
    if (!element) return false;
    const tag = element.tagName?.toUpperCase();
    return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean((element as HTMLElement).isContentEditable)
    );
}

function bodySiblingsOutside(node: HTMLElement, doc: Document): HTMLElement[] {
    if (!doc.body?.children) return [];
    let root: HTMLElement | null = node;
    while (root?.parentElement && root.parentElement !== doc.body) root = root.parentElement;
    if (!root || root.parentElement !== doc.body) return [];
    return Array.from(doc.body.children).filter((child) => child !== root) as HTMLElement[];
}

function focusNativeNode(node: ViewInstance | null | undefined): void {
    if (!node) return;
    const target = node as unknown as {
        focus?: () => void;
        setNativeProps?: (props: { hasTVPreferredFocus: boolean }) => void;
    };
    target.focus?.();
    // RN 0.88 gates View.focus() behind enableImperativeFocus (off in Expo Go), while Android's
    // ReactViewManager always calls view.requestFocus() when hasTVPreferredFocus flips to true.
    if (Platform.OS === 'android') {
        target.setNativeProps?.({ hasTVPreferredFocus: true });
        requestAnimationFrame(() => target.setNativeProps?.({ hasTVPreferredFocus: false }));
    }
    const tag = findNodeHandle(node as unknown as Parameters<typeof findNodeHandle>[0]);
    if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag);
}

type DialogFocusOptions = {
    open: boolean;
    modal: boolean;
    containerRef: RefObject<ViewInstance | null>;
    nativeFocusRef?: RefObject<ViewInstance | null>;
    returnFocusTo?: RefObject<ViewInstance | null>;
    coveredRefs?: readonly RefObject<ViewInstance | null>[];
    onClose: () => void;
};

/**
 * Coordinates web and native focus entry, Escape dismissal, modal Tab trapping, inert
 * background/covered regions, descendant-removal focus recovery, and dismissal-only focus return
 * for `BottomSheet` and `SidePanel`.
 *
 * Focus returns to `returnFocusTo` (or the opener captured on open) when dismissed via Close,
 * scrim, Escape, or Android Back. When closed externally (such as choosing a tab) while focus is
 * already on a usable control outside the container, focus stays on that external control.
 *
 * @param options.open - Whether the dialog is open.
 * @param options.modal - True for `BottomSheet` (marks page siblings inert and traps Tab); false
 *   for `SidePanel` (marks `coveredRefs` inert without trapping Tab).
 * @param options.containerRef - Ref to the dialog DOM element.
 * @param options.nativeFocusRef - Optional native control ref (such as SidePanel's Close button)
 *   to focus for hardware keyboard and screen readers on open.
 * @param options.returnFocusTo - Optional opener ref overriding the active element captured on open.
 * @param options.coveredRefs - Refs to covered regions marked inert while a non-modal panel is open.
 * @param options.onClose - Called when Escape dismisses the container.
 */
export function useDialogFocus({
    open,
    modal,
    containerRef,
    nativeFocusRef,
    returnFocusTo,
    coveredRefs,
    onClose,
}: DialogFocusOptions): () => void {
    const openerRef = useRef<HTMLElement | null>(null);
    const dismissedByContainerRef = useRef(false);
    const lastFocusedInsideRef = useRef<Element | null>(null);
    const handleClose = useEffectEvent(onClose);
    const getReturnTarget = useEffectEvent(
        () => (returnFocusTo?.current as unknown as HTMLElement | null) ?? openerRef.current,
    );
    const getNativeReturnTarget = useEffectEvent(() => returnFocusTo?.current ?? null);

    // Record the web opener before any inert change blurs it.
    useLayoutEffect(() => {
        if (!open) return;
        dismissedByContainerRef.current = false;
        const doc = getWebDocument();
        const container = containerRef.current as unknown as HTMLElement | null;
        if (!doc || !container) return;

        openerRef.current =
            doc.activeElement &&
            doc.activeElement !== doc.body &&
            !container.contains(doc.activeElement)
                ? (doc.activeElement as HTMLElement)
                : null;
    }, [open, containerRef]);

    // Apply inert in layout phase so cleanup always clears inert before useEffect returns focus.
    useLayoutEffect(() => {
        if (!open) return;
        const doc = getWebDocument();
        const container = containerRef.current as unknown as HTMLElement | null;
        if (!doc || !container) return;

        const targets = modal
            ? bodySiblingsOutside(container, doc)
            : (coveredRefs ?? []).map((ref) => ref.current as unknown as HTMLElement | null);
        return setInert(targets);
    }, [open, modal, containerRef, coveredRefs]);

    // Web focus entry, Escape/Tab handling, descendant-removal recovery, and focus return.
    useEffect(() => {
        if (!open) return;
        const doc = getWebDocument();
        const container = containerRef.current as unknown as HTMLElement | null;
        if (!doc || !container) return;

        focusFirstIn(container);
        lastFocusedInsideRef.current =
            doc.activeElement && container.contains(doc.activeElement) ? doc.activeElement : null;

        const handleFocusIn = (event: Event) => {
            const target = event.target as Element | null;
            lastFocusedInsideRef.current = target && container.contains(target) ? target : null;
        };

        const observer =
            typeof MutationObserver === 'function'
                ? new MutationObserver(() => {
                      const prev = lastFocusedInsideRef.current;
                      if (!prev || prev.isConnected) return;
                      const active = doc.activeElement;
                      const dropped = !active || active === doc.body || !active.isConnected;
                      if (dropped) {
                          focusFirstIn(container);
                          lastFocusedInsideRef.current =
                              doc.activeElement && container.contains(doc.activeElement)
                                  ? doc.activeElement
                                  : null;
                      }
                  })
                : null;
        observer?.observe(container, { childList: true, subtree: true });

        const handleKeyDown = (event: KeyboardEvent) => {
            if (modal) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    dismissedByContainerRef.current = true;
                    handleClose();
                    return;
                }
                trapTabKey(container, doc.activeElement, event);
                return;
            }
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            if (container.closest?.('[inert]')) return;
            const active = doc.activeElement;
            if (active && !container.contains(active) && isTextInput(active)) return;
            event.preventDefault();
            dismissedByContainerRef.current = true;
            handleClose();
        };

        doc.addEventListener('focusin', handleFocusIn);
        doc.addEventListener('keydown', handleKeyDown, modal);
        return () => {
            observer?.disconnect();
            doc.removeEventListener('focusin', handleFocusIn);
            doc.removeEventListener('keydown', handleKeyDown, modal);
            const active = doc.activeElement;
            const onExternalControl = Boolean(
                active && active !== doc.body && active.isConnected && !container.contains(active),
            );
            if (dismissedByContainerRef.current || !onExternalControl) {
                restoreFocus(getReturnTarget());
            }
        };
    }, [open, modal, containerRef]);

    // Native hardware-keyboard and screen-reader focus entry/return for SidePanel.
    useEffect(() => {
        if (!open || Platform.OS === 'web' || !nativeFocusRef) return;
        dismissedByContainerRef.current = false;
        const enterFrame = requestAnimationFrame(() => focusNativeNode(nativeFocusRef.current));
        return () => {
            cancelAnimationFrame(enterFrame);
            if (dismissedByContainerRef.current) {
                const target = getNativeReturnTarget();
                requestAnimationFrame(() => focusNativeNode(target));
            }
        };
    }, [open, nativeFocusRef]);

    return useCallback(() => {
        dismissedByContainerRef.current = true;
    }, []);
}

/**
 * Shared scroll-body keyboard focus support for `BottomSheet` and `SidePanel`. Adds `tabIndex={0}`
 * on web only when content overflows vertically, with either a standard card ring or an inset ring
 * (`outlineOffset: -4`) that stays visible inside edge-to-edge panels.
 *
 * @param inset - Whether to draw the focus ring inside the scroll view's edges. Defaults to false.
 */
export function useScrollableBodyFocus(inset = false) {
    const metricsRef = useRef({ layout: 0, content: 0 });
    const [overflows, setOverflows] = useState(false);
    const { focusVisible, handlers } = useFocusVisible();

    const sync = () => {
        const { layout, content } = metricsRef.current;
        setOverflows(layout > 0 && content > layout + 1);
    };

    const webProps =
        Platform.OS === 'web' && overflows ? ({ tabIndex: 0, ...handlers } as object) : undefined;

    return {
        scrollProps: {
            onLayout: (event: LayoutChangeEvent) => {
                metricsRef.current.layout = event.nativeEvent.layout.height;
                sync();
            },
            onContentSizeChange: (_width: number, height: number) => {
                metricsRef.current.content = height;
                sync();
            },
            ...webProps,
        },
        focusRingStyle: focusVisible
            ? ((inset ? styles.insetFocusRing : focusRings.card) as ViewStyle)
            : undefined,
    };
}

const styles = StyleSheet.create({
    insetFocusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: -4,
        outlineColor: colors.structural,
    },
});
