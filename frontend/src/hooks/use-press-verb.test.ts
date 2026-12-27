import { renderHook } from '@testing-library/react-native';

import { setWindow } from '@/test-utils/window';

import { usePressVerb } from './use-press-verb';

describe('usePressVerb', () => {
    it('is Click on desktop and Tap in every other layout, as the window resizes', async () => {
        await setWindow({ width: 1440 });
        const { result } = await renderHook(() => usePressVerb());

        expect(result.current).toBe('Click');

        for (const width of [1180, 820, 390]) {
            await setWindow({ width });

            expect(result.current).toBe('Tap');
        }
    });
});
