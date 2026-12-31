import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { ConditionEffect } from '@/api/character-sheet';
import { InsetPressable } from '@/components/inset-pressable';
import { RowText } from '@/components/sheet-blocks/row-text';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors } from '@/theme';

type EffectRowProps = {
    name: string;
    effect: ConditionEffect;
    ruled: boolean;
    expanded: boolean;
    onToggle: () => void;
    countDown: ReactNode;
    children: ReactNode;
};

/**
 * One source of an active condition, with when it ends. The player's own opens in place to change it.
 *
 * @param props.name - The condition's name.
 * @param props.effect - The source, and when it ends.
 * @param props.ruled - Whether to draw a rule above it. Every row but the first.
 * @param props.expanded - Whether it's open.
 * @param props.onToggle - Opens or closes it.
 * @param props.countDown - What stays beside it while it's closed, or null.
 * @param props.children - What it opens to.
 */
export function EffectRow({
    name,
    effect,
    ruled,
    expanded,
    onToggle,
    countDown,
    children,
}: EffectRowProps) {
    const stacked = useStackedRows();
    const line = effectLine(effect);
    const text = <RowText name={name} summary={line} />;

    return (
        <View testID="condition-effect" style={[styles.effect, ruled && styles.ruled]}>
            {effect.source === 'player' ? (
                <View style={[styles.top, stacked && styles.topStacked]}>
                    <InsetPressable
                        aria-label={`${name}, ${line}`}
                        aria-expanded={expanded}
                        onPress={onToggle}
                        style={[styles.heading, !stacked && styles.fill]}
                    >
                        {text}
                        <Svg
                            aria-hidden
                            width={10}
                            height={10}
                            viewBox="0 0 10 10"
                            fill="none"
                            stroke={colors.structural}
                            strokeWidth={1.8}
                        >
                            <Path d={expanded ? 'M1 7l4-4 4 4' : 'M1 3l4 4 4-4'} />
                        </Svg>
                    </InsetPressable>
                    {countDown}
                </View>
            ) : (
                <View style={styles.heading}>{text}</View>
            )}
            {expanded && <View style={styles.editor}>{children}</View>}
        </View>
    );
}

/** Where an effect comes from, unless that's the player, and when it ends. */
function effectLine({ source, source_name, ends }: ConditionEffect): string {
    if (source === 'zero_hit_points') return 'Stays until hit points rise above 0';
    if (source === 'player' || source_name === null) return capitalized(endText(ends));
    // The player can't end it, so it doesn't say that they do.
    return ends.kind === 'by_hand' ? source_name : `${source_name}, ${endText(ends)}`;
}

/** When an effect ends, in the rest preview's words. */
function endText({ kind, rounds }: ConditionEffect['ends']): string {
    switch (kind) {
        case 'rounds':
            return `${rounds} ${rounds === 1 ? 'round' : 'rounds'} left`;
        case 'any_rest':
            return 'until any rest';
        case 'long_rest':
            return 'until a long rest';
        case 'by_hand':
            return 'until you end it';
        case 'automatic':
            return 'ends on its own';
    }
}

function capitalized(text: string) {
    return text[0].toUpperCase() + text.slice(1);
}

const styles = StyleSheet.create({
    effect: { paddingVertical: 4 },
    ruled: { borderTopWidth: 1.5, borderTopColor: colors.rule },
    top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    topStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 6, paddingBottom: 6 },
    heading: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
    fill: { flex: 1 },
    editor: { gap: 11, paddingTop: 7, paddingBottom: 11 },
});
