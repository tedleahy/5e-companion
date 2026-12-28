import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { focusRings } from '@/components/focus-ring';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { colors, fonts } from '@/theme';

import { plateControlProps } from './plate-control';

const REST_HIT_SLOP: HitSlop = { top: 8, bottom: 8, left: 0, right: 0 };

type RestButtonProps = {
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
};

/**
 * The accent Rest button on the tall plates.
 *
 * @param props.onPress - Runs when pressed. Leave unset until rests exist.
 * @param props.style - Where the button goes in its row.
 */
export function RestButton({ onPress, style }: RestButtonProps) {
    const { pressed, focusVisible, handlers } = usePressFeedback();

    return (
        <Pressable
            role="button"
            {...plateControlProps('rest')}
            hitSlop={REST_HIT_SLOP}
            onPress={onPress}
            {...handlers}
            style={[
                styles.button,
                pressed && styles.pressed,
                focusVisible && focusRings.plate,
                style,
            ]}
        >
            <HitArea hitSlop={REST_HIT_SLOP} />
            <Text numberOfLines={1} style={styles.text}>
                Rest
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    button: {
        position: 'relative',
        paddingVertical: 6,
        paddingHorizontal: 12,
        minWidth: 44,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.accent,
    },
    pressed: {
        boxShadow: `inset 0 0 0 2px ${colors.onAccent}`,
    },
    text: {
        fontFamily: fonts.bold,
        fontSize: 12,
        lineHeight: 16,
        color: colors.onAccent,
    },
});
