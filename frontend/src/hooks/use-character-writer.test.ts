import { act } from '@testing-library/react-native';

import { characterSheetQueryKey } from '@/api/characters';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient, renderHookWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

import { useCharacterWriter } from './use-character-writer';

let requests: HeldRequest[];

beforeEach(() => {
    requests = holdRequests();
});

afterEach(stopHoldingRequests);

describe('useCharacterWriter', () => {
    it('shows one character at a time, and still has the draft on return', async () => {
        const client = createTestQueryClient();
        for (const name of ['brenna', 'thorn'] as const) {
            client.setQueryData(characterSheetQueryKey(name), loadSheetFixture(name));
        }
        const options = { client, initialProps: { id: 'brenna' } };
        const useWriter = ({ id }: { id: string }) => useCharacterWriter(id);
        const { result, rerender, unmount } = await renderHookWithQuery(useWriter, options);

        await act(async () => result.current[1].editNotes('Mine'));

        expect(result.current[0].notes.draft).toBe('Mine');

        await rerender({ id: 'thorn' });

        expect(result.current[0].notes.draft).toBeNull();

        await unmount();
        const reopened = await renderHookWithQuery(useWriter, options);

        expect(reopened.result.current[0].notes.draft).toBe('Mine');

        await act(async () => reopened.result.current[1].saveNotes());

        expect(requests[0].path).toBe('brenna/notes');

        await reopened.unmount();
        client.clear();
    });
});
