import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { isValidElement, type ReactNode } from 'react';

import type { ActiveCondition, CharacterSheet, EndChoice } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import type { WebPage } from '@/test-utils/web-page';
import { setWindow } from '@/test-utils/window';

import { CharacterSheetScreen } from '../..';

/** Brenna's sheet, changed, as Rails would send it at a version. */
export function sheetWith(changes: Partial<CharacterSheet>, lock_version = 0): CharacterSheet {
    return { ...loadSheetFixture('brenna'), ...changes, lock_version };
}

/** A condition the player added, with another end. */
export function ending(condition: ActiveCondition, ends: EndChoice): ActiveCondition {
    return { ...condition, effects: [{ ...condition.effects[0], ends }] };
}

export const rounds = (count: number): EndChoice => ({ kind: 'rounds', rounds: count });

/** Shows Brenna's sheet, already loaded and changed, and opens Status from Condition. */
export async function openStatus(changes: Partial<CharacterSheet> = {}, width = 820) {
    await setWindow({ width, height: 900, fontScale: 1 });
    const client = createTestQueryClient();
    const queryKey = characterSheetQueryKey('brenna');
    client.setQueryDefaults(queryKey, { staleTime: Infinity, gcTime: Infinity });
    client.setQueryData(queryKey, sheetWith(changes));
    const view = await renderWithQuery(<CharacterSheetScreen id="brenna" />, client);
    await reopen();
    return view;
}

export const reopen = async () =>
    fireEvent.press(screen.getByRole('button', { name: /^Condition\. Open status/ }));
export const status = () => within(screen.getByLabelText('Status', { exact: true }));

/** Opens Add condition from Status, and types a name if there is one. */
export async function openCustom(name?: string) {
    // A phone's second modal waits until the first is up, which Jest's never says.
    await fireEvent(screen.getByLabelText('Status', { exact: true }), 'show');
    await fireEvent.press(status().getByRole('button', { name: 'Custom condition' }));
    if (name !== undefined) await fireEvent.changeText(nameField(), name);
}
export const addCondition = () => within(screen.getByLabelText('Add condition'));
export const nameField = () => addCondition().getByLabelText('Name');

/** The props of what the app last gave focus to, for a control that the fake page can't tell by its attributes. */
export const focusedProps = (page: WebPage) =>
    (page.focus.mock.contexts.at(-1) as { props: Record<string, any> }).props;

/** The text in what React was given to draw. */
export function textOf(node: ReactNode): string {
    if (Array.isArray(node)) return node.map(textOf).join('');
    if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
    return typeof node === 'string' ? node : '';
}

/** Tells everything around a control that it has focus. Jest's own events stop at the first handler. */
export const focus = (control: ReturnType<typeof screen.getByRole>) =>
    act(async () => {
        for (let one = control.parent; one; one = one.parent) one.props.onFocus?.();
    });
