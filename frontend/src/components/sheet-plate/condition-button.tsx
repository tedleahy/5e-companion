import { use } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { focusRings } from '@/components/focus-ring';
import { HitArea } from '@/components/hit-area';
import { MARK_BORDER_WIDTH, MARK_BUTTON_HIT_SLOP } from '@/components/marks';
import { SurfaceContext, useOpener } from '@/components/sheet-containers/surface-context';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { colors, fonts } from '@/theme';

import { plateControlProps, type PlateStatus } from './plate-control';

/** Brings the 28-point plus up to a 44-point touch target. */
const ICON_HIT_SLOP = 8;

type ConditionButtonProps = {
    marks?: (PlateStatus | undefined)[];
    look?: 'tall' | 'compact' | 'icon';
};

/**
 * The dashed `+ Condition` control on the header plates that opens the status sheet for
 * inspiration, conditions, and exhaustion.
 *
 * When Status was opened from a mark that isn't on this plate, this button is ringed for it and gets
 * focus back. The mark can go while Status is open, or a resize can bring a plate without it.
 *
 * @param props.marks - The status marks beside it, which open Status themselves. Defaults to none.
 * @param props.look - `tall` for the top of a row of marks, `compact` for the middle of a compact plate,
 *   or `icon` for its plus alone, which doesn't grow with the text. Defaults to `tall`.
 */
export function ConditionButton({ marks = [], look = 'tall' }: ConditionButtonProps) {
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const { opened } = use(SurfaceContext);
    const isMarkElsewhere =
        opened?.surface === 'status' && !marks.some((mark) => mark === opened.control);
    const { expanded, openerProps } = useOpener(
        'status',
        isMarkElsewhere ? opened.control : undefined,
    );
    const isIcon = look === 'icon';
    const hitSlop = isIcon ? ICON_HIT_SLOP : MARK_BUTTON_HIT_SLOP;
    const iconSize = isIcon ? 13 : 11;

    return (
        <Pressable
            {...handlers}
            {...openerProps}
            role="button"
            aria-label="Condition. Open status: inspiration, conditions and exhaustion"
            {...plateControlProps('condition')}
            hitSlop={hitSlop}
            style={[
                styles.condition,
                look !== 'tall' && styles.centered,
                isIcon && styles.icon,
                (pressed || expanded) && styles.conditionPressed,
                focusVisible && focusRings.plate,
            ]}
        >
            <HitArea hitSlop={hitSlop} borderWidth={MARK_BORDER_WIDTH} />
            <Svg
                aria-hidden
                width={iconSize}
                height={iconSize}
                viewBox="0 0 16 16"
                fill="none"
                strokeWidth={1.8}
            >
                <Path testID="condition-plus" d="M8 3v10M3 8h10" stroke={colors.onStructural} />
            </Svg>
            {!isIcon && (
                <Text numberOfLines={1} style={styles.conditionText}>
                    Condition
                </Text>
            )}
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
    centered: {
        alignSelf: 'center',
    },
    icon: {
        width: 28,
        height: 28,
        justifyContent: 'center',
        paddingVertical: 0,
        paddingLeft: 0,
        paddingRight: 0,
        flexShrink: 0,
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
