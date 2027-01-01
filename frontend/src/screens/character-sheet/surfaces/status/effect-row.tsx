import type { ReactNode, Ref } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { ConditionEffect } from '@/api/character-sheet';
import { InsetPressable } from '@/components/inset-pressable';
import { RowText } from '@/components/sheet-blocks/row-text';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors } from '@/theme';

import { endText } from './effects';

type EffectRowProps = {
    ref?: Ref<ViewInstance>;
    name: string;
    effect: ConditionEffect;
    ruled: boolean;
    expanded: boolean;
    onToggle: () => void;
    onFocusLost: () => void;
    countDown: ReactNode;
    failure: ReactNode;
    children: ReactNode;
};

/**
 * One source of an active condition, with when it ends. The player's own opens in place to change it.
 *
 * @param props.ref - Set to the button that opens it.
 * @param props.name - The condition's name.
 * @param props.effect - The source, and when it ends.
 * @param props.ruled - Whether to draw a rule above it. Every row but the first.
 * @param props.expanded - Whether it's open.
 * @param props.onToggle - Opens or closes it.
 * @param props.onFocusLost - Gives focus to something else when a refresh takes the row.
 * @param props.countDown - What stays beside it while it's closed, or null.
 * @param props.failure - What went wrong with the last change to it, or null.
 * @param props.children - What it opens to.
 */
export function EffectRow({
    ref,
    name,
    effect,
    ruled,
    expanded,
    onToggle,
    onFocusLost,
    countDown,
    failure,
    children,
}: EffectRowProps) {
    const stacked = useStackedRows();
    const text = <RowText name={name} summary={effectLine(effect)} />;

    return (
        <KeepsFocus
            testID="condition-effect"
            onLost={onFocusLost}
            style={[styles.effect, ruled && styles.ruled]}
        >
            {effect.source === 'player' ? (
                <View style={[styles.top, stacked && styles.topStacked]}>
                    <InsetPressable
                        ref={ref}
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
            {failure}
            {expanded && <View style={styles.editor}>{children}</View>}
        </KeepsFocus>
    );
}

/** Where an effect comes from, unless that's the player, and when it ends. */
function effectLine({ source, source_name, ends }: ConditionEffect): string {
    if (source === 'zero_hit_points') return 'Stays until hit points rise above 0';
    const ending = ends.kind === 'rounds' ? `${endText(ends)} left` : endText(ends);
    if (source === 'player' || source_name === null) return capitalized(ending);
    // The player can't end it, so it doesn't say that they do.
    return ends.kind === 'by_hand' ? source_name : `${source_name}, ${ending}`;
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
