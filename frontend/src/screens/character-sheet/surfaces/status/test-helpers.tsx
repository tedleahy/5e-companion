import { act, fireEvent, screen, within } from '@testing-library/react-native';

import type { ActiveCondition, CharacterSheet, EndChoice } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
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

/** Tells everything around a control that it has focus. Jest's own events stop at the first handler. */
export const focus = (control: ReturnType<typeof screen.getByRole>) =>
    act(async () => {
        for (let one = control.parent; one; one = one.parent) one.props.onFocus?.();
    });
