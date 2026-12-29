import type { Component } from 'react';
import { Text, View } from 'react-native';

import { mockWebPage, type WebPage } from '@/test-utils/web-page';

type Listener = (event: unknown) => void;
type WebNode = Component<Record<string, unknown>> & {
    inert?: boolean;
    parentElement?: unknown;
    contains?: (node: unknown) => boolean;
    isConnected?: boolean;
    focus?: (options?: { preventScroll?: boolean }) => void;
    getAttribute?: (name: string) => string | null;
};

export type KeyEvent = {
    key: string;
    shiftKey?: boolean;
    defaultPrevented?: boolean;
    preventDefault: jest.Mock;
    stopPropagation: jest.Mock;
};

export type ContainerWebEnv = WebPage & {
    /** A fake sibling of the modal root under `document.body`, representing the page behind it. */
    pageSibling: { inert: boolean };
    /** Dispatches a keyboard event through capture then bubble listeners on `document`. */
    pressKey: (
        key: string,
        options?: { shiftKey?: boolean; defaultPrevented?: boolean },
    ) => KeyEvent;
    /** Focuses the element matching `selector` and notifies `focusin` listeners. */
    focusControl: (selector: string) => WebNode;
    /** Marks an ancestor/element as inert (or clears it) for testing inert-subtree guards. */
    setElementInert: (selector: string, value: boolean) => void;
};

type ObserverRecord = {
    target: WebNode;
    callback: (records: unknown[]) => void;
};

/**
 * Extends `mockWebPage()` with real keydown/focusin listeners, compound focusable-selector
 * queries, `document.body.children` siblings, `inert`/`closest`, and `MutationObserver` so
 * `BottomSheet` and `SidePanel` run the exact same DOM code paths in Jest as in a browser.
 */
export function mockContainerWebEnv(): ContainerWebEnv {
    const base = mockWebPage();
    const doc = globalThis.document as unknown as Record<string, unknown>;
    const captureListeners: Record<string, Listener[]> = {};
    const bubbleListeners: Record<string, Listener[]> = {};
    const observers = new Set<ObserverRecord>();
    const inertNodes = new WeakSet<object>();

    const pageSibling = { inert: false };
    const modalRoot = { parentElement: null as unknown };
    const body = doc.body as Record<string, unknown>;
    modalRoot.parentElement = body;
    body.children = [pageSibling, modalRoot];

    const addListener = (type: string, fn: Listener, capture?: boolean | { capture?: boolean }) => {
        const isCapture = typeof capture === 'boolean' ? capture : Boolean(capture?.capture);
        const map = isCapture ? captureListeners : bubbleListeners;
        map[type] = [...(map[type] ?? []), fn];
    };
    const removeListener = (
        type: string,
        fn: Listener,
        capture?: boolean | { capture?: boolean },
    ) => {
        const isCapture = typeof capture === 'boolean' ? capture : Boolean(capture?.capture);
        const map = isCapture ? captureListeners : bubbleListeners;
        map[type] = (map[type] ?? []).filter((entry) => entry !== fn);
    };

    doc.addEventListener = addListener;
    doc.removeEventListener = removeListener;

    const origQueryAll = (
        View.prototype as unknown as { querySelectorAll: (s: string) => WebNode[] }
    ).querySelectorAll;
    const origFocus = (View.prototype as unknown as { focus: (o?: unknown) => void }).focus;
    const origUnmount = View.prototype.componentWillUnmount;
    const originalMO = globalThis.MutationObserver;

    class FakeMutationObserver {
        private callback: (records: unknown[]) => void;
        private record: ObserverRecord | null = null;

        constructor(callback: (records: unknown[]) => void) {
            this.callback = callback;
        }
        observe(target: WebNode) {
            this.record = { target, callback: this.callback };
            observers.add(this.record);
        }
        disconnect() {
            if (this.record) observers.delete(this.record);
            this.record = null;
        }
    }

    Object.defineProperty(globalThis, 'MutationObserver', {
        configurable: true,
        writable: true,
        value: FakeMutationObserver,
    });

    const nodeListeners = new WeakMap<object, Record<string, Listener[]>>();
    const patchProto = (proto: object) => {
        const descriptors: PropertyDescriptorMap = {
            focus: {
                configurable: true,
                value(this: WebNode, options?: unknown) {
                    if (isNodeInert(this, inertNodes)) return;
                    origFocus.call(this, options);
                    fireFocusIn(this, bubbleListeners, nodeListeners);
                },
            },
            addEventListener: {
                configurable: true,
                value(this: object, type: string, fn: Listener) {
                    const map = nodeListeners.get(this) ?? {};
                    map[type] = [...(map[type] ?? []), fn];
                    nodeListeners.set(this, map);
                },
            },
            removeEventListener: {
                configurable: true,
                value(this: object, type: string, fn: Listener) {
                    const map = nodeListeners.get(this);
                    if (!map) return;
                    map[type] = (map[type] ?? []).filter((entry) => entry !== fn);
                },
            },
            parentElement: {
                configurable: true,
                get(this: WebNode) {
                    // Any dialog sits under `modalRoot` so `bodySiblingsOutside` finds `pageSibling`.
                    return this.props?.role === 'dialog' ? modalRoot : null;
                },
            },
            inert: {
                configurable: true,
                get(this: object) {
                    return inertNodes.has(this);
                },
                set(this: object, value: boolean) {
                    if (value) inertNodes.add(this);
                    else inertNodes.delete(this);
                },
            },
            closest: {
                configurable: true,
                value(this: WebNode, selector: string) {
                    if (selector.includes('[inert]') && isNodeInert(this, inertNodes)) return this;
                    return null;
                },
            },
            querySelectorAll: {
                configurable: true,
                value(this: WebNode, selector: string) {
                    if (!selector.includes(',')) return origQueryAll.call(this, selector);
                    // Matches Pressable controls (`role="button"` / `"link"` / `"tab"`) and `tabIndex`.
                    const seen = new Set<WebNode>();
                    for (const part of [
                        '[role="button"]',
                        '[role="link"]',
                        '[role="tab"]',
                        '[tabIndex]',
                    ]) {
                        for (const node of origQueryAll.call(this, part)) seen.add(node);
                    }
                    return [...seen];
                },
            },
            componentWillUnmount: {
                configurable: true,
                value(this: WebNode) {
                    const matched = [...observers].filter(({ target }) => target.contains?.(this));
                    origUnmount?.call(this);
                    for (const { callback } of matched) {
                        callback([{ removedNodes: [this] }]);
                    }
                },
            },
        };
        const saved = Object.keys(descriptors).map(
            (key) => [key, Object.getOwnPropertyDescriptor(proto, key)] as const,
        );
        for (const [key, desc] of Object.entries(descriptors)) {
            Object.defineProperty(proto, key, desc);
        }
        return () => {
            for (const [key, desc] of saved) {
                if (desc) Object.defineProperty(proto, key, desc);
                else delete (proto as Record<string, unknown>)[key];
            }
        };
    };

    const undoProtos = [patchProto(View.prototype), patchProto(Text.prototype)];

    return {
        ...base,
        pageSibling,
        pressKey(key, options = {}) {
            const event: KeyEvent = {
                key,
                shiftKey: options.shiftKey ?? false,
                defaultPrevented: options.defaultPrevented ?? false,
                preventDefault: jest.fn(() => {
                    event.defaultPrevented = true;
                }),
                stopPropagation: jest.fn(),
            };
            let stopped = false;
            event.stopPropagation.mockImplementation(() => {
                stopped = true;
            });
            for (const fn of [...(captureListeners.keydown ?? [])]) {
                fn(event);
                if (stopped) return event;
            }
            for (const fn of [...(bubbleListeners.keydown ?? [])]) {
                fn(event);
                if (stopped) return event;
            }
            return event;
        },
        focusControl(selector) {
            base.focusOn(selector);
            const active = doc.activeElement as WebNode;
            fireFocusIn(active, bubbleListeners, nodeListeners);
            return active;
        },
        setElementInert(selector, value) {
            const node = (
                View.prototype as unknown as { querySelector: (s: string) => WebNode | null }
            ).querySelector
                ? origQueryAll.call(doc.activeElement as WebNode, selector)[0]
                : null;
            if (node) {
                node.inert = value;
                return;
            }
            base.focusOn(selector);
            (doc.activeElement as WebNode).inert = value;
        },
        restore() {
            observers.clear();
            for (const undo of undoProtos) undo();
            if (originalMO === undefined) {
                delete (globalThis as Record<string, unknown>).MutationObserver;
            } else {
                Object.defineProperty(globalThis, 'MutationObserver', {
                    configurable: true,
                    writable: true,
                    value: originalMO,
                });
            }
            base.restore();
        },
    };
}

function isNodeInert(node: WebNode, inertNodes: WeakSet<object>): boolean {
    if (inertNodes.has(node)) return true;
    type Fiber = { return: Fiber | null; stateNode: unknown };
    let fiber = (node as unknown as { _reactInternals?: Fiber })._reactInternals ?? null;
    while (fiber) {
        if (
            fiber.stateNode &&
            typeof fiber.stateNode === 'object' &&
            inertNodes.has(fiber.stateNode)
        ) {
            return true;
        }
        fiber = fiber.return;
    }
    return false;
}

function fireFocusIn(
    target: WebNode,
    docBubble: Record<string, Listener[]>,
    nodeListeners: WeakMap<object, Record<string, Listener[]>>,
) {
    const event = { target };
    type Fiber = { return: Fiber | null; stateNode: unknown };
    let fiber = (target as unknown as { _reactInternals?: Fiber })._reactInternals ?? null;
    while (fiber) {
        const stateNode = fiber.stateNode;
        if (stateNode && typeof stateNode === 'object') {
            for (const fn of [...(nodeListeners.get(stateNode)?.focusin ?? [])]) fn(event);
        }
        fiber = fiber.return;
    }
    for (const fn of [...(docBubble.focusin ?? [])]) fn(event);
}
