import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { isFocusVisible } from '@/components/focus-visible';
import { HitArea } from '@/components/hit-area';
import { MARK_BORDER_WIDTH, MARK_BUTTON_HIT_SLOP } from '@/components/marks';
import { colors, fonts } from '@/theme';

import { plateFocusRing } from './focus-ring';

type ConditionButtonProps = {
    onPress?: () => void;
};

/**
 * The dashed `+ Condition` control on the tall header plate that opens the status sheet for
 * inspiration, conditions, and exhaustion.
 *
 * @param props.onPress - Runs when pressed. Leave unset until the status sheet exists.
 */
export function ConditionButton({ onPress }: ConditionButtonProps) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);

    return (
        <Pressable
            role="button"
            aria-label="Condition. Open status: inspiration, conditions and exhaustion"
            aria-haspopup="dialog"
            aria-expanded={false}
            hitSlop={MARK_BUTTON_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.condition,
                pressed && styles.conditionPressed,
                focusVisible && plateFocusRing,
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
