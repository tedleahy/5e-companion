import { Fragment, use, type ReactNode, type Ref } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type {
    ActiveCondition,
    ConditionEffect,
    StandardCondition,
    StandardConditionKey,
} from '@/api/character-sheet';
import { focusRings } from '@/components/focus-ring';
import { InsetPressable } from '@/components/inset-pressable';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { SurfaceContext } from '@/components/sheet-containers/surface-context';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { pressedProps } from './pressed-props';
import { STANDARD_CONDITIONS } from './standard-conditions';

type ConditionGridProps = {
    conditions: ActiveCondition[];
    isAdding: (key: StandardConditionKey) => boolean;
    onToggle: (key: StandardConditionKey) => void;
    buttonRef: (key: StandardConditionKey, view: ViewInstance | null) => void;
    onFocusLost: () => void;
    renderFailure: (key: StandardConditionKey | typeof CUSTOM) => ReactNode;
    customRef: Ref<ViewInstance>;
    onCustom: () => void;
};

/**
 * A button for each of the 14 conditions, on while something has given the character that one. One that
 * only something else can end stays on and can't be pressed. Custom comes last, in the cell that's left
 * beside them, or in a row of its own when there are two columns.
 *
 * @param props.conditions - The active conditions.
 * @param props.isAdding - Whether a condition is being added, which shows it as on already.
 * @param props.onToggle - Called with the condition to add or remove.
 * @param props.buttonRef - Called with each button as it comes and goes, to give it focus.
 * @param props.onFocusLost - Gives focus to something else when a button can't be pressed any more.
 * @param props.renderFailure - Returns what went wrong with adding a condition, or a `custom` one, to go
 *   under its row.
 * @param props.customRef - Set to Custom.
 * @param props.onCustom - Opens Add condition.
 */
export function ConditionGrid({
    conditions,
    isAdding,
    onToggle,
    buttonRef,
    onFocusLost,
    renderFailure,
    customRef,
    onCustom,
}: ConditionGridProps) {
    const { width: windowWidth } = useWindowDimensions();
    const { panel } = use(SurfaceContext);
    const isPhone = useBreakpoint() === 'phone';
    // At double size, two columns wouldn't fit the longest name on a phone.
    const scale = useTextScale(1.75);
    const available = (isPhone ? windowWidth : panel.width - panel.endInset) - 2 * BODY_PADDING;
    const columns = (available - 2 * GAP) / 3 < LONGEST_NAME * scale ? 2 : 3;
    const cells = [...STANDARD_CONDITIONS, { key: CUSTOM } as const];
    const rows = Array.from({ length: Math.ceil(cells.length / columns) }, (_, row) =>
        cells.slice(row * columns, (row + 1) * columns),
    );

    const renderToggle = ({ key, name }: StandardCondition) => {
        const effects = conditions.find((one) => one.key === key)?.effects ?? [];
        const held = isHeld(effects);
        return (
            <KeepsFocus key={key} works={!held} onLost={onFocusLost} style={styles.cell}>
                <ConditionToggle
                    ref={(view) => buttonRef(key, view)}
                    testID={`condition-${key}`}
                    name={name}
                    scale={scale}
                    on={effects.length > 0 || isAdding(key)}
                    busy={isAdding(key)}
                    held={held}
                    onPress={() => onToggle(key)}
                />
            </KeepsFocus>
        );
    };

    return (
        <View role="group" aria-label="Conditions" style={styles.grid}>
            {rows.map((row) => (
                <Fragment key={row[0].key}>
                    <View style={styles.row}>
                        {row.map((cell) =>
                            cell.key === CUSTOM ? (
                                <View key={CUSTOM} style={styles.cell}>
                                    <CustomButton
                                        ref={customRef}
                                        scale={scale}
                                        onPress={onCustom}
                                    />
                                </View>
                            ) : (
                                renderToggle(cell)
                            ),
                        )}
                    </View>
                    {row.map(({ key }) => (
                        <Fragment key={key}>{renderFailure(key)}</Fragment>
                    ))}
                </Fragment>
            ))}
        </View>
    );
}

type CustomButtonProps = { ref: Ref<ViewInstance>; scale: number; onPress: () => void };

function CustomButton({ ref, scale, onPress }: CustomButtonProps) {
    return (
        <InsetPressable
            ref={ref}
            aria-label="Custom condition"
            aria-haspopup="dialog"
            onPress={onPress}
            style={styles.custom}
        >
            <Svg
                aria-hidden
                width={12}
                height={12}
                viewBox="0 0 16 16"
                fill="none"
                stroke={colors.structural}
                strokeWidth={1.8}
            >
                <Path d="M8 3v10M3 8h10" />
            </Svg>
            <Text
                allowFontScaling={false}
                style={[
                    styles.name,
                    styles.nameOn,
                    { fontSize: 12.5 * scale, color: colors.structural },
                ]}
            >
                Custom
            </Text>
        </InsetPressable>
    );
}

/** Whether a condition is active, but not from anything the player can take away. */
export function isHeld(effects: ConditionEffect[]): boolean {
    return effects.length > 0 && effects.every(({ source }) => source !== 'player');
}

type ConditionToggleProps = {
    ref: (view: ViewInstance | null) => void;
    testID: string;
    name: string;
    scale: number;
    on: boolean;
    busy: boolean;
    held: boolean;
    onPress: () => void;
};

function ConditionToggle({
    ref,
    testID,
    name,
    scale,
    on,
    busy,
    held,
    onPress,
}: ConditionToggleProps) {
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const [fill, ink] = on
        ? ([colors.structural, colors.onStructural] as const)
        : ([colors.card, colors.structural] as const);

    return (
        <Pressable
            ref={ref}
            testID={testID}
            {...handlers}
            role="button"
            {...pressedProps(on)}
            aria-busy={busy}
            disabled={held}
            onPress={busy ? undefined : onPress}
            style={[
                styles.toggle,
                { backgroundColor: fill, boxShadow: `inset 0 0 0 1.5px ${colors.structural}` },
                pressed && { boxShadow: `inset 0 0 0 3px ${ink}` },
                focusVisible && focusRings.card,
            ]}
        >
            <Text
                allowFontScaling={false}
                style={[styles.name, on && styles.nameOn, { fontSize: 12.5 * scale, color: ink }]}
            >
                {name}
            </Text>
        </Pressable>
    );
}

/** The key of the cell that adds a condition of the player's own. */
const CUSTOM = 'custom';
/** Between the edge of the pad and what's in it, on each side, in points. */
const BODY_PADDING = 12;
const GAP = 6;
/** The room Incapacitated needs in its bold face, with a little on each side. */
const LONGEST_NAME = 93;

const styles = StyleSheet.create({
    grid: { gap: GAP },
    row: { flexDirection: 'row', gap: GAP },
    cell: { flex: 1 },
    toggle: { flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    custom: {
        flexGrow: 1,
        flexDirection: 'row',
        gap: 6,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: colors.structural,
    },
    name: { fontFamily: fonts.semiBold, textAlign: 'center' },
    nameOn: { fontFamily: fonts.bold },
});
