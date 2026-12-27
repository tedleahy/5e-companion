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
 * Selectors can only be made of `[name="value"]` parts, with the attribute names the web uses.
 */
export function mockWebPage(): WebPage {
    jest.replaceProperty(Platform, 'OS', 'web');
    const body = {};
    const page = { body, activeElement: body as unknown };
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
    const undo = [View.prototype, Text.prototype].map((prototype) => addTo(prototype, domMethods));
    const globals = globalThis as { document?: unknown };
    globals.document = page;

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
            delete globals.document;
            for (const restorePrototype of undo) restorePrototype();
        },
    };
}

/** Puts properties on a prototype, and returns a function that puts back what was there. */
function addTo(prototype: object, properties: PropertyDescriptorMap) {
    const before = Object.keys(properties).map(
        (name) => [name, Object.getOwnPropertyDescriptor(prototype, name)] as const,
    );
    for (const [name, property] of Object.entries(properties)) {
        Object.defineProperty(prototype, name, { ...property, configurable: true });
    }
    return () => {
        for (const [name, property] of before) {
            if (property) Object.defineProperty(prototype, name, property);
            else delete (prototype as Record<string, unknown>)[name];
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
    const parts = [...selector.matchAll(/\[([\w-]+)="([^"]*)"\]/g)];
    if (parts.map(([part]) => part).join('') !== selector) {
        throw new Error(`The fake page can't read the selector ${selector}`);
    }
    return parts.every(([, name, value]) => attribute(element, name) === value);
}

type Fiber = { return: Fiber | null; stateNode: unknown };

/** Whether an element is inside another, or is the same one. React's own tree is all there is to ask. */
function contains(outer: WebElement, inner: unknown) {
    let fiber = (inner as { _reactInternals?: Fiber } | null)?._reactInternals ?? null;
    while (fiber && fiber.stateNode !== outer) fiber = fiber.return;
    return fiber !== null;
}
