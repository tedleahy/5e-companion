import type { Component } from 'react';
import { Platform, Text, View } from 'react-native';

/** A rendered `View` or `Text`, as a ref holds it in Jest. */
type WebElement = Component<Record<string, any>>;

/** The fake page's focus, for a test to move and check. */
export type WebPage = {
    /** Every call the app makes to focus an element, on whichever element. */
    focus: jest.Mock;
    /** Focuses the first element matching a selector, such as `[data-testid="sheet-body"]`. */
    focusOn: (selector: string) => void;
    /** Drops focus to the page itself, as a click on nothing does. */
    blur: () => void;
    /** An attribute of the focused element, or null when it lacks it or nothing has focus. */
    focusedAttribute: (name: string) => string | null;
    /** Takes the fake away. Call it after each test. */
    restore: () => void;
};

/**
 * Gives rendered `View`s and `Text`s the parts of a browser page that keyboard focus needs, which
 * Jest lacks, and sets the platform to the web. As in a browser, an element that goes while it has
 * focus drops it to the page. Call it before rendering.
 *
 * Selectors can only be made of `[name="value"]` and `[name]` parts, with the attribute names the web
 * uses.
 */
export function mockWebPage(): WebPage {
    const platform = jest.replaceProperty(Platform, 'OS', 'web');
    const body = {};
    const page = {
        body,
        activeElement: body as unknown,
        addEventListener: () => {},
        removeEventListener: () => {},
    };
    const mounted = new Set<WebElement>();
    const focus = jest.fn(function (this: unknown) {
        page.activeElement = this;
    });

    const find = (selector: string, within?: WebElement) =>
        [...mounted].filter(
            (element) => matches(element, selector) && (!within || contains(within, element)),
        );

    const domMethods: PropertyDescriptorMap & ThisType<WebElement> = {
        focus: { value: focus },
        // For `:focus-visible`. Without a layout, there's nothing to do for a control that has a ring.
        matches: { value: () => false },
        isConnected: {
            get() {
                return mounted.has(this);
            },
        },
        contains: {
            value(other: WebElement) {
                return contains(this, other);
            },
        },
        getAttribute: {
            value(name: string) {
                return attribute(this, name);
            },
        },
        querySelector: {
            value(selector: string) {
                return find(selector, this)[0] ?? null;
            },
        },
        querySelectorAll: {
            value(selector: string) {
                return find(selector, this);
            },
        },
        componentDidMount: {
            value() {
                mounted.add(this);
            },
        },
        componentWillUnmount: {
            value() {
                mounted.delete(this);
                if (page.activeElement === this) page.activeElement = body;
            },
        },
    };
    const undo = [
        ...[View.prototype, Text.prototype].map((prototype) => addTo(prototype, domMethods)),
        addTo(globalThis, { document: { value: page } }),
    ];

    return {
        focus,
        focusOn: (selector) => {
            const [element] = find(selector);
            if (!element) throw new Error(`Nothing on the page matches ${selector}`);
            page.activeElement = element;
        },
        blur: () => {
            page.activeElement = body;
        },
        focusedAttribute: (name) =>
            page.activeElement === body ? null : attribute(page.activeElement as WebElement, name),
        restore: () => {
            for (const putBack of undo) putBack();
            platform.restore();
        },
    };
}

/** Puts properties on an object, and returns a function that puts back what was there. */
function addTo(target: object, properties: PropertyDescriptorMap) {
    const before = Object.keys(properties).map(
        (name) => [name, Object.getOwnPropertyDescriptor(target, name)] as const,
    );
    for (const [name, property] of Object.entries(properties)) {
        Object.defineProperty(target, name, { ...property, configurable: true });
    }
    return () => {
        for (const [name, property] of before) {
            if (property) Object.defineProperty(target, name, property);
            else delete (target as Record<string, unknown>)[name];
        }
    };
}

/** An element's attribute as React Native Web would write it, or null without one. */
function attribute({ props }: WebElement, name: string): string | null {
    // Pressable hands the first two to its View under their older React Native names.
    const values: Record<string, unknown> = {
        ...props,
        'aria-label': props['aria-label'] ?? props.accessibilityLabel,
        'aria-selected': props['aria-selected'] ?? props.accessibilityState?.selected,
        'data-testid': props.testID,
    };
    const value =
        values[name] ??
        (name.startsWith('data-') ? props.dataSet?.[camelCase(name.slice('data-'.length))] : null);
    return value == null ? null : String(value);
}

function camelCase(name: string) {
    return name.replace(/-(\w)/g, (_match, letter: string) => letter.toUpperCase());
}

function matches(element: WebElement, selector: string) {
    const parts = [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
    if (parts.map(([part]) => part).join('') !== selector) {
        throw new Error(`The fake page can't read the selector ${selector}`);
    }
    return parts.every(([, name, value]) => {
        const actual = attribute(element, name);
        return value === undefined ? actual !== null : actual === value;
    });
}

type Fiber = { return: Fiber | null; stateNode: unknown };

/** Whether an element is inside another, or is the same one. React's own tree is all there is to ask. */
function contains(outer: WebElement, inner: unknown) {
    let fiber = (inner as { _reactInternals?: Fiber } | null)?._reactInternals ?? null;
    while (fiber && fiber.stateNode !== outer) fiber = fiber.return;
    return fiber !== null;
}
