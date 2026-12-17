import { renderHook } from '@testing-library/react-native';

import { setFontScale } from '@/test-utils/window';

import { scaleText, useTextScale } from './use-text-scale';

describe('useTextScale', () => {
    it.each([
        { fontScale: 0.85, expected: 0.85 },
        { fontScale: 1.3, expected: 1.3 },
        { fontScale: 2, expected: 1.5 },
    ])('gives $expected at a system text size of $fontScale', async ({ fontScale, expected }) => {
        await setFontScale(fontScale);

        const { result } = await renderHook(() => useTextScale(1.5));

        expect(result.current).toBe(expected);
    });
});

describe('scaleText', () => {
    it('scales the line height with the font size', () => {
        expect(scaleText({ fontSize: 10, lineHeight: 14 }, 1.5)).toEqual({
            fontSize: 15,
            lineHeight: 21,
        });
    });
});
