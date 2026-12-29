import {
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useRef,
    useState,
    type RefObject,
} from 'react';
import { Platform, type LayoutChangeEvent, type ViewInstance } from 'react-native';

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
    // Jest's `mockWebPage` only understands attribute selectors; real browsers use the full list.
    const selector =
        typeof globalThis.document?.createElement === 'function'
            ? FOCUSABLE_SELECTOR
            : '[role="button"]';
    return Array.from(root.querySelectorAll(selector)).filter((element) => {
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

type DialogFocusOptions = {
    open: boolean;
    modal: boolean;
    containerRef: RefObject<ViewInstance | null>;
    returnFocusTo?: RefObject<ViewInstance | null>;
    coveredRefs?: readonly RefObject<ViewInstance | null>[];
    onClose: () => void;
};

/**
 * Coordinates web focus entry, Escape dismissal, modal Tab trapping, inert background/covered
 * regions, and focus return for `BottomSheet` and `SidePanel`. Clears `inert` during layout
 * cleanup before `useEffect` cleanup returns focus so openers inside previously inert regions
 * always accept focus.
 *
 * @param options.open - Whether the dialog is open.
 * @param options.modal - True for `BottomSheet` (marks page siblings inert and traps Tab); false
 *   for `SidePanel` (marks `coveredRefs` inert without trapping Tab).
 * @param options.containerRef - Ref to the dialog DOM element.
 * @param options.returnFocusTo - Optional opener ref overriding the active element captured on open.
 * @param options.coveredRefs - Refs to covered regions marked inert while a non-modal panel is open.
 * @param options.onClose - Called when Escape dismisses the container.
 */
export function useDialogFocus({
    open,
    modal,
    containerRef,
    returnFocusTo,
    coveredRefs,
    onClose,
}: DialogFocusOptions): () => void {
    const openerRef = useRef<HTMLElement | null>(null);
    const handleClose = useEffectEvent(onClose);
    const getReturnTarget = useEffectEvent(
        () => (returnFocusTo?.current as unknown as HTMLElement | null) ?? openerRef.current,
    );

    // Record the opener before any inert change blurs it.
    useLayoutEffect(() => {
        if (!open) return;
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

    useEffect(() => {
        if (!open) return;
        const doc = getWebDocument();
        const container = containerRef.current as unknown as HTMLElement | null;
        if (!doc || !container) return;

        focusFirstIn(container);

        const handleKeyDown = (event: KeyboardEvent) => {
            if (modal) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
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
            handleClose();
        };

        doc.addEventListener('keydown', handleKeyDown, modal);
        return () => {
            doc.removeEventListener('keydown', handleKeyDown, modal);
            restoreFocus(getReturnTarget());
        };
    }, [open, modal, containerRef]);

    return () => focusFirstIn(containerRef.current as unknown as HTMLElement | null);
}

/**
 * Tracks whether a `ScrollView` overflows vertically so web keyboard users can focus and scroll
 * overflowing body regions (satisfying WCAG scrollable-region keyboard access) without adding an
 * extra tab stop when content fits without scrolling.
 */
export function useOverflowFocusable() {
    const metricsRef = useRef({ layout: 0, content: 0 });
    const [overflows, setOverflows] = useState(false);

    const sync = () => {
        const { layout, content } = metricsRef.current;
        setOverflows(layout > 0 && content > layout + 1);
    };

    return {
        overflows,
        onLayout: (event: LayoutChangeEvent) => {
            metricsRef.current.layout = event.nativeEvent.layout.height;
            sync();
        },
        onContentSizeChange: (_width: number, height: number) => {
            metricsRef.current.content = height;
            sync();
        },
    };
}
