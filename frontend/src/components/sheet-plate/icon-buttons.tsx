import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { isFocusVisible } from '@/components/focus-visible';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { colors } from '@/theme';

import { plateFocusRing } from './focus-ring';
import { plateControlProps } from './plate-control';

const BACK_TALL_HIT_SLOP: HitSlop = 6;
const BACK_COMPACT_HIT_SLOP: HitSlop = { top: 6, bottom: 6, left: 8, right: 8 };

/**
 * The back chevron returning to the character list. Uses `dismissTo` so it pops back when the list
 * is underneath and replaces with the list when opened from a direct link.
 *
 * @param props.compact - Whether it's on the compact plate, where it's narrower.
 */
export function BackLink({ compact }: { compact: boolean }) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);
    const hitSlop = compact ? BACK_COMPACT_HIT_SLOP : BACK_TALL_HIT_SLOP;

    return (
        <Link href="/" dismissTo asChild>
            <Pressable
                role="link"
                aria-label="Back to characters"
                {...plateControlProps('back')}
                hitSlop={hitSlop}
                onPressIn={() => setPressed(true)}
                onPressOut={() => setPressed(false)}
                onFocus={(event) => setFocusVisible(isFocusVisible(event))}
                onBlur={() => setFocusVisible(false)}
                // Link's child can't take an array of styles.
                style={StyleSheet.flatten([
                    styles.iconButton,
                    compact && styles.iconButtonCompact,
                    pressed && styles.iconButtonPressed,
                    focusVisible && plateFocusRing,
                ])}
            >
                <HitArea hitSlop={hitSlop} />
                <Svg
                    aria-hidden
                    width={16}
                    height={16}
                    viewBox="0 0 16 16"
                    fill="none"
                    strokeWidth={1.8}
                >
                    <Path d="M10 3 5 8l5 5" stroke={colors.onStructural} />
                </Svg>
            </Pressable>
        </Link>
    );
}

const MENU_HIT_SLOP: HitSlop = 6;

/** The three dots that open the sheet menu, on the tall plate. */
export function MenuButton({ onPress }: { onPress?: () => void }) {
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);

    return (
        <Pressable
            role="button"
            aria-label="Sheet menu"
            aria-haspopup="dialog"
            aria-expanded={false}
            hitSlop={MENU_HIT_SLOP}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.iconButton,
                pressed && styles.iconButtonPressed,
                focusVisible && plateFocusRing,
            ]}
        >
            <HitArea hitSlop={MENU_HIT_SLOP} />
            <Svg
                aria-hidden
                width={16}
                height={16}
                viewBox="0 0 16 16"
                fill="none"
                strokeWidth={1.8}
            >
                <Circle cx={8} cy={3.2} r={1.1} stroke={colors.onStructural} />
                <Circle cx={8} cy={8} r={1.1} stroke={colors.onStructural} />
                <Circle cx={8} cy={12.8} r={1.1} stroke={colors.onStructural} />
            </Svg>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    iconButton: {
        position: 'relative',
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    iconButtonCompact: {
        width: 28,
    },
    iconButtonPressed: {
        boxShadow: `inset 0 0 0 2px ${colors.onStructural}`,
    },
});
