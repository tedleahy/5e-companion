import {
    focusableElementsIn,
    focusFirstIn,
    restoreFocus,
    setInert,
    trapTabKey,
} from './dialog-focus';

type FakeElementOptions = {
    tagName?: string;
    tabIndex?: number;
    disabled?: boolean;
    inert?: boolean;
    hidden?: boolean;
    visible?: boolean;
    children?: FakeElement[];
};

type FakeElement = {
    tagName: string;
    tabIndex: number;
    disabled: boolean;
    inert: boolean;
    hidden: boolean;
    isConnected: boolean;
    parentElement: FakeElement | null;
    children: FakeElement[];
    focus: jest.Mock;
    getClientRects: () => { length: number };
    closest: (selector: string) => FakeElement | null;
    querySelectorAll: () => FakeElement[];
    contains: (node: unknown) => boolean;
};

function makeElement(options: FakeElementOptions = {}): FakeElement {
    const element: FakeElement = {
        tagName: options.tagName ?? 'BUTTON',
        tabIndex: options.tabIndex ?? 0,
        disabled: options.disabled ?? false,
        inert: options.inert ?? false,
        hidden: options.hidden ?? false,
        isConnected: true,
        parentElement: null,
        children: options.children ?? [],
        focus: jest.fn(),
        getClientRects: () => ({ length: options.visible === false ? 0 : 1 }),
        closest(selector: string) {
            let current: FakeElement | null = this;
            while (current) {
                if (selector.includes('[hidden]') && current.hidden) return current;
                if (selector.includes('[inert]') && current.inert) return current;
                current = current.parentElement;
            }
            return null;
        },
        querySelectorAll() {
            const out: FakeElement[] = [];
            const walk = (node: FakeElement) => {
                for (const child of node.children) {
                    out.push(child);
                    walk(child);
                }
            };
            walk(this);
            return out;
        },
        contains(node: unknown) {
            if (node === this) return true;
            return this.children.some((child) => child.contains(node));
        },
    };
    for (const child of element.children) child.parentElement = element;
    return element;
}

describe('dialog-focus helpers', () => {
    it('collects only visible, enabled, non-inert focusable controls', () => {
        const activeButton = makeElement();
        const disabledButton = makeElement({ disabled: true });
        const negativeTab = makeElement({ tabIndex: -1 });
        const invisibleButton = makeElement({ visible: false });
        const hiddenParent = makeElement({ hidden: true, children: [makeElement()] });
        const inertParent = makeElement({ inert: true, children: [makeElement()] });
        const root = makeElement({
            tagName: 'DIV',
            tabIndex: -1,
            children: [
                activeButton,
                disabledButton,
                negativeTab,
                invisibleButton,
                hiddenParent,
                inertParent,
            ],
        });

        const found = focusableElementsIn(root as unknown as Element);

        expect(found).toEqual([activeButton]);
    });

    it('marks elements inert and restores each element to its prior inert state', () => {
        const normal = makeElement({ inert: false });
        const alreadyInert = makeElement({ inert: true });

        const restore = setInert([
            normal as unknown as HTMLElement,
            alreadyInert as unknown as HTMLElement,
        ]);

        expect(normal.inert).toBe(true);

        expect(alreadyInert.inert).toBe(true);

        restore();

        expect(normal.inert).toBe(false);

        expect(alreadyInert.inert).toBe(true);
    });

    it('focuses the first focusable control, or the container when none exist', () => {
        const first = makeElement();
        const second = makeElement();
        const withControls = makeElement({
            tagName: 'DIV',
            tabIndex: -1,
            children: [first, second],
        });

        focusFirstIn(withControls as unknown as HTMLElement);

        expect(first.focus).toHaveBeenCalledWith({ preventScroll: true });

        const empty = makeElement({ tagName: 'DIV', tabIndex: -1 });
        focusFirstIn(empty as unknown as HTMLElement);

        expect(empty.focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('cycles Tab and Shift+Tab inside the container', () => {
        const first = makeElement();
        const middle = makeElement();
        const last = makeElement();
        const container = makeElement({
            tagName: 'DIV',
            tabIndex: -1,
            children: [first, middle, last],
        });

        const makeTabEvent = (shiftKey: boolean) => ({
            key: 'Tab',
            shiftKey,
            preventDefault: jest.fn(),
        });

        const forwardEnd = makeTabEvent(false);
        trapTabKey(
            container as unknown as HTMLElement,
            last as unknown as Element,
            forwardEnd as unknown as KeyboardEvent,
        );

        expect(forwardEnd.preventDefault).toHaveBeenCalledTimes(1);

        expect(first.focus).toHaveBeenCalledTimes(1);

        const backwardStart = makeTabEvent(true);
        trapTabKey(
            container as unknown as HTMLElement,
            first as unknown as Element,
            backwardStart as unknown as KeyboardEvent,
        );

        expect(backwardStart.preventDefault).toHaveBeenCalledTimes(1);

        expect(last.focus).toHaveBeenCalledTimes(1);

        const middleTab = makeTabEvent(false);
        trapTabKey(
            container as unknown as HTMLElement,
            middle as unknown as Element,
            middleTab as unknown as KeyboardEvent,
        );

        expect(middleTab.preventDefault).not.toHaveBeenCalled();

        const outsideTab = makeTabEvent(false);
        trapTabKey(
            container as unknown as HTMLElement,
            makeElement() as unknown as Element,
            outsideTab as unknown as KeyboardEvent,
        );

        expect(outsideTab.preventDefault).toHaveBeenCalledTimes(1);

        expect(first.focus).toHaveBeenCalledTimes(2);
    });

    it('restores focus to a connected target and skips disconnected elements', () => {
        const connected = makeElement();
        const disconnected = makeElement();
        disconnected.isConnected = false;

        restoreFocus(connected as unknown as HTMLElement);

        expect(connected.focus).toHaveBeenCalledTimes(1);

        restoreFocus(disconnected as unknown as HTMLElement);

        expect(disconnected.focus).not.toHaveBeenCalled();
    });
});
