import { act, renderHook } from '@testing-library/react-native';

import { useCharacterSearch } from './use-character-search';

describe('useCharacterSearch', () => {
    it('keeps what was typed while the character stays the same', async () => {
        const { result, rerender } = await renderHook(
            ({ id }: { id: string }) => useCharacterSearch(id),
            { initialProps: { id: 'brenna' } },
        );

        expect(result.current[0]).toBe('');

        await act(() => result.current[1]('rope'));
        await rerender({ id: 'brenna' });

        expect(result.current[0]).toBe('rope');
    });

    it('empties for another character, and stays empty when the first comes back', async () => {
        const { result, rerender } = await renderHook(
            ({ id }: { id: string }) => useCharacterSearch(id),
            { initialProps: { id: 'brenna' } },
        );

        await act(() => result.current[1]('rope'));
        await rerender({ id: 'alarra' });

        expect(result.current[0]).toBe('');

        await rerender({ id: 'brenna' });

        expect(result.current[0]).toBe('');
    });
});
