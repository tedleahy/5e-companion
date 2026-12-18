import { useWindowDimensions } from 'react-native';

type TextSize = { fontSize: number; lineHeight: number };

/**
 * How much to enlarge text that only has limited room to grow. Give the `Text` `scaleText` sizes
 * and `allowFontScaling={false}`, or the system text size is applied twice.
 *
 * This replaces `maxFontSizeMultiplier`, which on Android limits `fontSize` but not `lineHeight`.
 *
 * @param max - The most the text may grow, where 2 is double its design size.
 */
export function useTextScale(max: number): number {
    const { fontScale } = useWindowDimensions();
    return Math.min(fontScale, max);
}

/** Multiplies a text size by a scale from `useTextScale`. */
export function scaleText({ fontSize, lineHeight }: TextSize, scale: number): TextSize {
    return { fontSize: fontSize * scale, lineHeight: lineHeight * scale };
}

/**
 * Whether the system text size is too large for a row to keep its values beside its text. Stack
 * them under the text instead, so no word has to split.
 */
export function useStackedRows(): boolean {
    return useWindowDimensions().fontScale > 1.3;
}
