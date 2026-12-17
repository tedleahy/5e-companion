import { useState } from 'react';
import { Platform, StyleSheet, Text, View, type ViewProps } from 'react-native';

import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { isFocusVisible } from './focus-visible';
import { HitArea } from './hit-area';
import { PrintPressable } from './print-pressable';
import { RowText } from './row-text';

/** The most uses drawn as pips. Nine don't fit beside their label on a 360-wide phone. */
const MAX_PIPS = 8;

const PIP_SIZE = 22;
/** Pips narrow to this from `WIDE_ROW` up, so a long row still leaves room for its label. */
const WIDE_ROW_PIP_WIDTH = 20;
const WIDE_ROW = 5;
const PIP_GAP = 4;

type ResourceRowProps = {
    name: string;
    summary: string;
    current: number;
    maximum: number;
    ruled?: boolean;
};

/**
 * Something with uses to spend: its name, a line about it, and a pip per use. A pool too big for
 * pips shows a count between minus and plus instead.
 *
 * @param props.name - The resource's name, which also names its control.
 * @param props.summary - The line under the name, from `resourceSummary`.
 * @param props.current - The uses left.
 * @param props.maximum - The uses there are after resting.
 * @param props.ruled - Whether to draw a rule above the row. Every row in a block but its first.
 */
export function ResourceRow({ name, summary, current, maximum, ruled = false }: ResourceRowProps) {
    const stacked = useStackedRows();

    return (
        <View
            testID="resource-row"
            style={[styles.row, ruled && styles.ruled, stacked && styles.rowStacked]}
        >
            <RowText name={name} summary={summary} stacked={stacked} />
            {maximum > MAX_PIPS ? (
                <Pool name={name} current={current} maximum={maximum} />
            ) : (
                <PipRow label={name} current={current} maximum={maximum} />
            )}
        </View>
    );
}

/** A count between minus and plus, for a pool too big for pips. */
function Pool({ name, current, maximum }: { name: string; current: number; maximum: number }) {
    return (
        <View testID="pool" style={styles.pool}>
            <Step label={`Spend 1 from ${name}`} sign={'−'} />
            <Text style={styles.count}>
                <Text style={styles.current}>{current}</Text>/{maximum}
            </Text>
            <Step label={`Restore 1 to ${name}`} sign="+" />
        </View>
    );
}

function Step({ label, sign }: { label: string; sign: string }) {
    return (
        <PrintPressable role="button" aria-label={label} depth={3} hitSlop={2} style={styles.step}>
            <Text allowFontScaling={false} style={styles.sign}>
                {sign}
            </Text>
        </PrintPressable>
    );
}

type PipRowProps = {
    label: string;
    current: number;
    maximum: number;
};

/**
 * A pip per use, filled for the uses left. Screen readers get the whole row as one adjustable
 * control, and the pips are only touch targets.
 *
 * @param props.label - What the uses are of, such as `Pact magic` or `1st level slots`.
 * @param props.current - The uses left.
 * @param props.maximum - The uses there are after resting, 1 to 8. `ResourceRow` shows more.
 */
export function PipRow({ label, current, maximum }: PipRowProps) {
    const [focusVisible, setFocusVisible] = useState(false);
    // Only `adjustable` gets swipes up and down from VoiceOver, and React Native Web would turn it
    // into a slider.
    const control: ViewProps =
        Platform.OS === 'web'
            ? { role: 'spinbutton', tabIndex: 0 }
            : { accessibilityRole: 'adjustable' };

    return (
        <View
            {...control}
            accessible
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={maximum}
            aria-valuenow={current}
            aria-valuetext={`${current} of ${maximum} left`}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[styles.pips, focusVisible && styles.focusRing]}
        >
            {Array.from({ length: maximum }, (_, index) => (
                <Pip
                    key={index}
                    filled={index < current}
                    width={maximum >= WIDE_ROW ? WIDE_ROW_PIP_WIDTH : PIP_SIZE}
                    alone={maximum === 1}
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

/**
 * One box in a pip row. A plain view rather than a pressable, which would take focus from the row.
 *
 * @param props.filled - Whether this use is left.
 * @param props.width - The pip's width in points.
 * @param props.alone - Whether it's the only pip, so it has to answer 44 wide by itself. Otherwise
 *   it answers to halfway across the gap to the next one.
 */
function Pip({ filled, width, alone }: { filled: boolean; width: number; alone: boolean }) {
    const [pressed, setPressed] = useState(false);
    const side = alone ? FULL_SLOP : PIP_GAP / 2;
    const hitSlop = { top: FULL_SLOP, bottom: FULL_SLOP, left: side, right: side };

    return (
        <View
            testID="pip"
            hitSlop={hitSlop}
            onStartShouldSetResponder={() => true}
            onResponderGrant={() => setPressed(true)}
            onResponderRelease={() => setPressed(false)}
            onResponderTerminate={() => setPressed(false)}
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
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingBottom: 11,
    },
    ruled: {
        paddingTop: 11,
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    rowStacked: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    pips: {
        flexDirection: 'row',
        gap: PIP_GAP,
    },
    focusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 4,
        outlineColor: colors.structural,
    },
    pool: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    count: {
        fontFamily: fonts.medium,
        fontSize: 12.5,
        color: colors.dim,
    },
    current: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
    step: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    sign: {
        fontFamily: fonts.bold,
        fontSize: 20,
        color: colors.structural,
    },
});
