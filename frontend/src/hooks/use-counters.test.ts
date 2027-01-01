import { act } from '@testing-library/react-native';

import { characterSheetQueryKey } from '@/api/characters';
import { createTestQueryClient, renderHookWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';

import { useCounters } from './use-counters';

it("has a saved count before the screen's own sheet does", async () => {
    const sheet = loadSheetFixture('brenna');
    const client = createTestQueryClient();
    client.setQueryDefaults(characterSheetQueryKey('brenna'), { gcTime: Infinity });
    const { result } = await renderHookWithQuery(() => useCounters(sheet), { client });
    const pactMagic = () => result.current.find(({ name }) => name === 'Pact magic')!.current;

    expect(pactMagic()).toBe(1);

    const resources = sheet.resources.map((resource) => ({ ...resource, current: 0 }));
    await act(() => client.setQueryData(characterSheetQueryKey('brenna'), { ...sheet, resources }));

    expect(pactMagic()).toBe(0);
});
