import { Platform, StyleSheet, View } from 'react-native';

type HitAreaProps = {
    hitSlop: number;
    borderWidth?: number;
};

/**
 * An invisible child that makes a pressable answer past its edges on web, where React Native Web
 * ignores `hitSlop`. Presses on it count as presses on its parent. It draws nothing on native, so
 * give the pressable the same `hitSlop` there.
 *
 * @param props.hitSlop - How far past each outer edge of the parent presses count, in points.
 * @param props.borderWidth - The parent's border width. An absolute child is placed from inside the
 *   border, so this is added to reach `hitSlop` past the outer edge. Defaults to 0.
 */
export function HitArea({ hitSlop, borderWidth = 0 }: HitAreaProps) {
    if (Platform.OS !== 'web') return null;

    const inset = -(hitSlop + borderWidth);
    return (
        <View
            aria-hidden
            testID="hit-area"
            style={[styles.hitArea, { top: inset, right: inset, bottom: inset, left: inset }]}
        />
    );
}

const styles = StyleSheet.create({
    hitArea: {
        position: 'absolute',
    },
});
