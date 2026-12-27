import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { focusRings } from '@/components/focus-ring';
import { HitArea } from '@/components/hit-area';
import { MARK_BORDER_WIDTH, MARK_BUTTON_HIT_SLOP } from '@/components/marks';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { colors, fonts } from '@/theme';

import { plateControlProps } from './plate-control';

type ConditionButtonProps = {
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
};

/**
 * The dashed `+ Condition` control on the header plates that opens the status sheet for
 * inspiration, conditions, and exhaustion.
 *
 * @param props.onPress - Runs when pressed. Leave unset until the status sheet exists.
 * @param props.style - Where the button goes in its row. It's at the top by default.
 */
export function ConditionButton({ onPress, style }: ConditionButtonProps) {
    const { pressed, focusVisible, handlers } = usePressFeedback();

    return (
        <Pressable
            {...handlers}
            role="button"
            aria-label="Condition. Open status: inspiration, conditions and exhaustion"
            aria-haspopup="dialog"
            aria-expanded={false}
            {...plateControlProps('condition')}
            hitSlop={MARK_BUTTON_HIT_SLOP}
            onPress={onPress}
            style={[
                styles.condition,
                pressed && styles.conditionPressed,
                focusVisible && focusRings.plate,
                style,
            ]}
        >
            <HitArea hitSlop={MARK_BUTTON_HIT_SLOP} borderWidth={MARK_BORDER_WIDTH} />
            <Svg
                aria-hidden
                width={11}
                height={11}
                viewBox="0 0 16 16"
                fill="none"
                strokeWidth={1.8}
            >
                <Path testID="condition-plus" d="M8 3v10M3 8h10" stroke={colors.onStructural} />
            </Svg>
            <Text numberOfLines={1} style={styles.conditionText}>
                Condition
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    condition: {
        position: 'relative',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 3,
        paddingLeft: 6,
        paddingRight: 8,
        borderWidth: MARK_BORDER_WIDTH,
        borderStyle: 'dashed',
        borderColor: colors.onStructural,
        alignSelf: 'flex-start',
    },
    conditionPressed: {
        boxShadow: `inset 0 0 0 2px ${colors.onStructural}`,
    },
    conditionText: {
        fontFamily: fonts.bold,
        fontSize: 11,
        lineHeight: 15,
        color: colors.onStructural,
    },
});
