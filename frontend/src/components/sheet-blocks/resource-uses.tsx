import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { PrintPressable } from '@/components/print-pressable';
import { VisuallyHidden } from '@/components/visually-hidden';
import { colors, fonts } from '@/theme';

import { MAX_PIPS, PipRow } from './pip-row';

type ResourceUsesProps = {
    name: string;
    current: number;
    maximum: number | null;
    unlimited: boolean;
};

/** Pips need at least one box and enough boxes to show every remaining use. */
export function hasPips(
    resource: ResourceUsesProps,
): resource is ResourceUsesProps & { maximum: number } {
    const { current, maximum, unlimited } = resource;
    return (
        !unlimited && maximum !== null && maximum > 0 && maximum <= MAX_PIPS && current <= maximum
    );
}

/**
 * The uses of one resource: a pip each, or a count between minus and plus when pips can't show
 * the count. Unlimited uses show an infinity sign, with nothing to spend.
 *
 * @param props.name - The resource's name, which also names its control.
 * @param props.current - The uses left. Not shown when they're unlimited.
 * @param props.maximum - The uses there are after resting, or null when that's unknown or unlimited.
 * @param props.unlimited - Whether the uses never run out.
 */
export function ResourceUses(props: ResourceUsesProps) {
    const { name, current, maximum } = props;
    if (props.unlimited) {
        return (
            <Spoken words="Unlimited">
                <Text style={styles.unlimited}>∞</Text>
            </Spoken>
        );
    }
    if (hasPips(props)) return <PipRow label={name} current={current} maximum={props.maximum} />;

    const count = (
        <Text style={styles.count}>
            <Text style={styles.current}>{current}</Text>/{maximum ?? '?'}
        </Text>
    );

    return (
        <View testID="pool" style={styles.pool}>
            <Step label={`Spend 1 from ${name}`} sign={'−'} />
            {maximum === null ? (
                <Spoken words={`${current} left, maximum unknown`}>{count}</Spoken>
            ) : (
                count
            )}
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

/**
 * Has screen readers say words in place of a symbol they'd read badly or skip.
 *
 * @param props.words - What to say.
 * @param props.children - The text to show.
 */
function Spoken({ words, children }: { words: string; children: ReactNode }) {
    // The web ignores a label on an element with no role, so there the symbol is hidden and a hidden
    // line says the words instead.
    if (Platform.OS !== 'web') {
        return (
            <View accessible aria-label={words}>
                {children}
            </View>
        );
    }

    return (
        <View>
            <View aria-hidden>{children}</View>
            <VisuallyHidden>
                <Text>{words}</Text>
            </VisuallyHidden>
        </View>
    );
}

const styles = StyleSheet.create({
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
    unlimited: {
        fontFamily: fonts.bold,
        // The font draws this sign small, so it needs a bigger size to hold its own beside 22-point pips.
        fontSize: 34,
        lineHeight: 34,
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
