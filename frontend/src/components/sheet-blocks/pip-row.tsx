import { useRef, useState, type Ref } from 'react';
import {
    Platform,
    StyleSheet,
    View,
    type GestureResponderEvent,
    type KeyDownEvent,
    type ViewInstance,
    type ViewProps,
} from 'react-native';

import { HitArea } from '@/components/hit-area';
import { useFocusVisible } from '@/hooks/use-press-feedback';
import { colors } from '@/theme';

/** The most uses drawn as pips. Nine don't fit beside their label on a 360-wide phone. */
export const MAX_PIPS = 8;

const PIP_SIZE = 22;
/** Pips narrow to this from `WIDE_ROW` up, so a long row still leaves room for its label. */
const WIDE_ROW_PIP_WIDTH = 20;
const WIDE_ROW = 5;
const PIP_GAP = 4;

function pipWidth(maximum: number): number {
    return maximum >= WIDE_ROW ? WIDE_ROW_PIP_WIDTH : PIP_SIZE;
}

/** How wide a row of `maximum` pips is, in points. It never shrinks or grows with the text. */
export function pipRowWidth(maximum: number): number {
    return maximum * pipWidth(maximum) + (maximum - 1) * PIP_GAP;
}

type PipRowProps = {
    label: string;
    current: number;
    maximum: number;
    onChange: (count: number) => void;
    ref?: Ref<ViewInstance>;
};

/**
 * A pip per use, filled for the uses left. Screen readers get the whole row as one adjustable
 * control, and the pips are only touch targets. Any filled one spends a use and any empty one restores
 * one, so touching the neighbor of the pip that was meant does the same.
 *
 * @param props.label - What the uses are of, such as `Pact magic` or `1st level slots`.
 * @param props.current - The uses left.
 * @param props.maximum - The uses there are after resting, 1 to 8. `ResourceRow` shows a count for more.
 * @param props.onChange - Saves a new count, from 0 to `maximum`. Never called with the same one.
 * @param props.ref - Set to the control.
 */
export function PipRow({ label, current, maximum, onChange, ref }: PipRowProps) {
    const { focusVisible, handlers } = useFocusVisible();

    /** Changes to a count, unless it's already that or it's past either end. */
    const changeTo = (count: number) => {
        if (count !== current && count >= 0 && count <= maximum) onChange(count);
    };

    const handleKeyDown = (event: KeyDownEvent) => {
        const { key, altKey, ctrlKey, metaKey } = event.nativeEvent;
        // With these held it's a browser shortcut, such as Alt and Left for Back.
        if (altKey || ctrlKey || metaKey) return;

        const counts: Record<string, number> = {
            ArrowDown: current - 1,
            ArrowLeft: current - 1,
            ArrowUp: current + 1,
            ArrowRight: current + 1,
            Home: 0,
            End: maximum,
        };
        if (!(key in counts)) return;

        // The page would scroll, even with nothing left to spend.
        event.preventDefault();
        changeTo(counts[key]);
    };

    // Only `adjustable` gets swipes up and down from VoiceOver, and React Native Web would turn it
    // into a slider.
    const control: ViewProps =
        Platform.OS === 'web'
            ? { role: 'spinbutton', tabIndex: 0, onKeyDown: handleKeyDown }
            : {
                  accessibilityRole: 'adjustable',
                  accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
                  onAccessibilityAction: ({ nativeEvent }) =>
                      changeTo(current + (nativeEvent.actionName === 'increment' ? 1 : -1)),
              };

    return (
        <View
            ref={ref}
            {...control}
            accessible
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={maximum}
            aria-valuenow={current}
            aria-valuetext={`${current} of ${maximum} left`}
            {...handlers}
            style={[styles.pips, focusVisible && styles.focusRing]}
        >
            {Array.from({ length: maximum }, (_, index) => (
                <Pip
                    key={index}
                    filled={index < current}
                    width={pipWidth(maximum)}
                    alone={maximum === 1}
                    onPress={() => changeTo(index < current ? current - 1 : current + 1)}
                />
            ))}
        </View>
    );
}

const PRESS_RING = `inset 0 0 0 2px ${colors.structural}`;
/** A filled pip is the ring's own ink, so a light line inside the ring keeps it visible. */
const FILLED_PRESS_RING = `${PRESS_RING}, inset 0 0 0 4px ${colors.card}`;

/** Reaches 44 from the pip's 22 points. */
const FULL_SLOP = 11;

/** How far a finger wobbles during a tap, in points, as Android counts it. */
const TAP_WOBBLE = 8;

/**
 * One box in a pip row. A plain view rather than a pressable, which would take focus from the row.
 *
 * @param props.filled - Whether this use is left.
 * @param props.width - The pip's width in points.
 * @param props.alone - Whether it's the only pip, so it has to answer 44 wide by itself. Otherwise
 *   it answers to halfway across the gap to the next one.
 * @param props.onPress - Runs when a touch ends on it.
 */
function Pip({
    filled,
    width,
    alone,
    onPress,
}: {
    filled: boolean;
    width: number;
    alone: boolean;
    onPress: () => void;
}) {
    const [pressed, setPressed] = useState(false);
    /** Where the touch began, or null once it has ended or slid off. */
    const start = useRef<{
        pageX: number;
        pageY: number;
        locationX: number;
        locationY: number;
    } | null>(null);
    const side = alone ? FULL_SLOP : PIP_GAP / 2;
    const hitSlop = { top: FULL_SLOP, bottom: FULL_SLOP, left: side, right: side };

    const endTouch = () => {
        start.current = null;
        setPressed(false);
    };

    /** Ends the touch once it's outside the pip's hit area. A tap that wobbles over the edge still counts. */
    const slide = ({ nativeEvent }: GestureResponderEvent) => {
        if (!start.current) return;
        const { pageX, pageY, locationX, locationY } = start.current;
        const moved = { x: nativeEvent.pageX - pageX, y: nativeEvent.pageY - pageY };
        if (Math.hypot(moved.x, moved.y) <= TAP_WOBBLE) return;

        const x = locationX + moved.x;
        const y = locationY + moved.y;
        const inside =
            x >= -side && x <= width + side && y >= -FULL_SLOP && y <= PIP_SIZE + FULL_SLOP;
        if (!inside) endTouch();
    };

    return (
        <View
            testID="pip"
            hitSlop={hitSlop}
            onStartShouldSetResponder={() => true}
            onResponderGrant={({ nativeEvent: { pageX, pageY, locationX, locationY } }) => {
                start.current = { pageX, pageY, locationX, locationY };
                setPressed(true);
            }}
            onResponderMove={slide}
            onResponderRelease={(event) => {
                slide(event);
                if (start.current) onPress();
                endTouch();
            }}
            onResponderTerminate={endTouch}
            style={[
                { width, height: PIP_SIZE },
                { backgroundColor: filled ? colors.structural : colors.track },
                pressed && { boxShadow: filled ? FILLED_PRESS_RING : PRESS_RING },
            ]}
        >
            <HitArea hitSlop={hitSlop} />
        </View>
    );
}

const styles = StyleSheet.create({
    pips: {
        flexDirection: 'row',
        // Seven or eight don't fit across a half-width casting card. Wrapped lines are far enough
        // apart that their hit areas don't overlap.
        flexWrap: 'wrap',
        maxWidth: '100%',
        columnGap: PIP_GAP,
        rowGap: FULL_SLOP * 2,
    },
    focusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 4,
        outlineColor: colors.structural,
    },
});
