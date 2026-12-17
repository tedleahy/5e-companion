import { Platform, StyleSheet, View } from 'react-native';

/** Hit slop distance in points, either uniform on all sides or per edge. */
export type HitSlop =
    | number
    | {
          top?: number;
          right?: number;
          bottom?: number;
          left?: number;
      };

type HitAreaProps = {
    hitSlop: HitSlop;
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

    const edges =
        typeof hitSlop === 'number'
            ? { top: hitSlop, right: hitSlop, bottom: hitSlop, left: hitSlop }
            : {
                  top: hitSlop.top ?? 0,
                  right: hitSlop.right ?? 0,
                  bottom: hitSlop.bottom ?? 0,
                  left: hitSlop.left ?? 0,
              };

    return (
        <View
            aria-hidden
            testID="hit-area"
            style={[
                styles.hitArea,
                {
                    top: -(edges.top + borderWidth),
                    right: -(edges.right + borderWidth),
                    bottom: -(edges.bottom + borderWidth),
                    left: -(edges.left + borderWidth),
                },
            ]}
        />
    );
}

const styles = StyleSheet.create({
    hitArea: {
        position: 'absolute',
    },
});
