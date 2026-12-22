import { screen } from '@testing-library/react-native';

/** A rendered element, as the screen queries return it. */
export type Element = ReturnType<typeof screen.getByTestId>;

/** Every piece of text inside `element`, in the order it's read. */
export function texts(element: Element): string[] {
    return element.children.flatMap((child) => (typeof child === 'string' ? child : texts(child)));
}

/** The text of each block on the screen, under its title. */
export function blocks(): Record<string, string[]> {
    return Object.fromEntries(
        screen.queryAllByTestId('block').map((block) => {
            const [title, ...rest] = texts(block);
            return [title, rest];
        }),
    );
}

/** Every heading on the screen, as its text and level. */
export function headings() {
    return screen.getAllByRole('heading').map(({ props }) => [props.children, props['aria-level']]);
}
