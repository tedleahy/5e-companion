import { act, waitFor } from '@testing-library/react-native';

import { renderHookWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture, type SheetFixtureName } from '@/test-utils/sheet-fixtures';

import { useCharacterSheet } from './use-character-sheet';

/** Each request sent, oldest first. Brenna and Thorn are answered, and any other id waits. */
let requests: { id: string; signal: AbortSignal }[];

beforeEach(() => {
    // The cache drops an unused sheet on a five minute timer, which would keep Jest open.
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
    process.env.EXPO_PUBLIC_API_TOKEN = 'test-token';
    requests = [];

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const id = String(input).split('/').pop()!;
        requests.push({ id, signal: init!.signal! });
        if (id !== 'brenna' && id !== 'thorn') return new Promise<Response>(() => {});

        const json = async () => loadSheetFixture(id as SheetFixtureName);
        return { ok: true, status: 200, json } as Response;
    });
});

afterEach(() => {
    jest.useRealTimers();
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_TOKEN;
});

describe('useCharacterSheet', () => {
    it("never shows one character's sheet for another", async () => {
        const { result, rerender } = await renderHookWithQuery(
            ({ id }: { id: string }) => useCharacterSheet(id),
            { initialProps: { id: 'brenna' } },
        );
        await waitFor(() => expect(result.current.data?.name).toBe('Brenna Duskhollow'));

        await rerender({ id: 'slow' });

        expect(result.current.data).toBeUndefined();

        await rerender({ id: 'thorn' });
        await waitFor(() => expect(result.current.data?.name).toBe('Thorn Grimsby'));
    });

    it('cancels the request when the screen goes', async () => {
        const { unmount } = await renderHookWithQuery(() => useCharacterSheet('slow'));
        const [{ signal }] = requests;

        expect(signal.aborted).toBe(false);

        await act(async () => unmount());

        expect(signal.aborted).toBe(true);
    });
});
