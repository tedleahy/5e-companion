import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { isFocusVisible } from '@/components/focus-visible';
import { Heading } from '@/components/heading';
import { HitArea } from '@/components/hit-area';
import { colors, dropShadow, typography } from '@/theme';

/** The structural plate across the top of a sheet, with Back and a title, such as the name. */
export function Plate({ title }: { title: string }) {
    return (
        <View style={styles.plate}>
            <BackLink />
            <Heading level={1} numberOfLines={1} style={[typography.nameDesktop, styles.title]}>
                {title}
            </Heading>
        </View>
    );
}

/**
 * The chevron that goes back to the list. It returns to the list underneath when there is one, and
 * otherwise puts the list in the sheet's place, such as when the sheet was opened from a link.
 */
function BackLink() {
    const [focusVisible, setFocusVisible] = useState(false);

    return (
        <Link href="/" dismissTo asChild>
            <Pressable
                aria-label="Back to characters"
                onFocus={(event) => setFocusVisible(isFocusVisible(event))}
                onBlur={() => setFocusVisible(false)}
                hitSlop={BACK_HIT_SLOP}
                // Link's child can't take an array of styles.
                style={StyleSheet.flatten([styles.back, focusVisible && styles.backFocusRing])}
            >
                <HitArea hitSlop={BACK_HIT_SLOP} />
                <Svg width={16} height={16} viewBox="0 0 16 16" fill="none" strokeWidth={1.8}>
                    <Path d="M10 3 5 8l5 5" stroke={colors.onStructural} />
                </Svg>
            </Pressable>
        </Link>
    );
}

const BACK_SIZE = 32;
/** Brings the hit area to 44 points square. */
const BACK_HIT_SLOP = (44 - BACK_SIZE) / 2;

const styles = StyleSheet.create({
    plate: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        paddingVertical: 13,
        paddingHorizontal: 14,
        backgroundColor: colors.structural,
        boxShadow: dropShadow(5, 'accent'),
    },
    title: {
        flex: 1,
        minWidth: 0,
        color: colors.onStructural,
    },
    back: {
        width: BACK_SIZE,
        height: BACK_SIZE,
        alignItems: 'center',
        justifyContent: 'center',
    },
    backFocusRing: {
        outlineStyle: 'solid',
        outlineWidth: 2,
        outlineOffset: 3,
        outlineColor: colors.onStructural,
    },
});
