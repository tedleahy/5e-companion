import { act } from '@testing-library/react-native';
import { Dimensions, type ScaledSize } from 'react-native';

/**
 * Changes the window that components read with `useWindowDimensions`.
 *
 * @param changes - The values to change, in points. The rest stay as they are.
 */
export async function setWindow(changes: Partial<ScaledSize>) {
    await act(async () => Dimensions.set({ window: { ...Dimensions.get('window'), ...changes } }));
}

/**
 * Sets the system text size. React Native's Jest window starts at 2, so call this with 1 before
 * each test of a component's normal look.
 *
 * @param fontScale - The multiplier, where 1 is the default and Android's largest is 2.
 */
export async function setFontScale(fontScale: number) {
    await setWindow({ fontScale });
}
