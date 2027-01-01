import { StyleSheet, Text, View } from 'react-native';

import type { ShortRestPreview } from '@/api/character-sheet-writes';
import { Block } from '@/components/sheet-blocks/block';
import { PadSwitch } from '@/components/sheet-containers/pad-switch';
import type { Rest } from '@/hooks/use-rest';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { StepPair } from './step-pair';
import { restStyles } from './styles';

type Spending = ShortRestPreview['spending'];

/**
 * Chooses how many hit dice to spend, and from which pool when there are several. The dice left come
 * from the sheet, so they can still be chosen when a preview fails.
 *
 * @param props.rest - The rest being planned.
 * @param props.onFocusLost - Moves focus on when neither stepper button can take it.
 */
export function SpendDice({ rest, onFocusLost }: { rest: Rest; onFocusLost: () => void }) {
    const fontSize = 36 * useTextScale(1.25);
    const { spending } = (rest.preview ?? {}) as Partial<ShortRestPreview>;
    const pools = rest.sheet.resources.filter(({ kind }) => kind === 'hit_dice');
    const pool =
        pools.find(({ id }) => id === rest.poolId) ??
        pools.find((one) => one.current > 0) ??
        pools[0];
    if (!pool) return null;

    const dieOf = (id: string) => spending?.pools.find((one) => one.resource_id === id)?.die;
    const left = ({ current, maximum }: typeof pool) =>
        maximum === null ? `${current} left` : `${current} of ${maximum} left`;
    const count = rest.spends.find(({ resource_id }) => resource_id === pool.id)?.count ?? 0;
    const canRaise = count < pool.current && dieOf(pool.id) !== null;
    const set = (to: number) => rest.setDice(pool.id, to);

    return (
        <Block
            title="Spend hit dice"
            note={pools.length === 1 ? left(pool) : undefined}
            headingLevel={3}
        >
            {pools.length > 1 && (
                <View style={styles.pools}>
                    <PadSwitch
                        role="radiogroup"
                        label="Which hit dice"
                        options={pools.map((one) => ({
                            key: one.id,
                            label: [
                                one.name.replace(/ hit dice$/i, ''),
                                dieOf(one.id) && `d${dieOf(one.id)}`,
                            ]
                                .filter(Boolean)
                                .join(' '),
                            detail: left(one),
                        }))}
                        value={pool.id}
                        onChange={rest.pickPool}
                        optionWidth={110}
                        outlined
                    />
                </View>
            )}
            <StepPair
                size="large"
                lowerLabel="One less"
                raiseLabel="One more"
                onLower={count > 0 ? () => set(count - 1) : null}
                onRaise={canRaise ? () => set(count + 1) : null}
                onFocusLost={onFocusLost}
            >
                <Text
                    aria-live="polite"
                    allowFontScaling={false}
                    style={[styles.count, { fontSize }]}
                >
                    {count}
                </Text>
            </StepPair>
            <Text style={[restStyles.note, styles.note]}>
                {pool.current === 0
                    ? 'No hit dice left to spend.'
                    : explainDice(pool.id, count, spending, hitPointsAfter(rest))}
            </Text>
        </Block>
    );
}

/** What the rest would bring hit points to, or undefined until Rails has worked that out. */
function hitPointsAfter({ preview, isCurrent }: Rest) {
    return isCurrent
        ? preview?.changes.find(({ kind }) => kind === 'hit_points')?.after
        : undefined;
}

/**
 * Says what some dice from one pool would do.
 *
 * @param poolId - The pool they're from.
 * @param count - How many dice.
 * @param spending - What Rails says of every pool, or undefined until it has answered.
 * @param reached - The hit points that every die chosen would reach on average, or undefined while
 *   that's being worked out.
 */
function explainDice(
    poolId: string,
    count: number,
    spending: Spending | undefined,
    reached: number | undefined,
): string {
    const pool = spending?.pools.find(({ resource_id }) => resource_id === poolId);
    if (!pool) return 'Each die heals what it rolls, plus the Constitution modifier.';
    const { die, modifier } = pool;
    if (die === null) return "The size of this die isn't recorded, so it can't be spent.";

    const size = Math.abs(modifier);
    const sign = modifier < 0 ? '−' : '+';
    if (count === 0) {
        return modifier === 0
            ? `Each d${die} heals what it rolls.`
            : `Each d${die} heals what it rolls ${sign} ${size}, the Constitution modifier.`;
    }

    const dice = `${count}d${die}`;
    const sum =
        modifier === 0
            ? `${dice}, and a Constitution modifier of 0 adds nothing.`
            : `${dice} ${sign} ${count * size}, because each die ${
                  modifier < 0 ? 'takes off' : 'adds'
              } the Constitution modifier.`;
    const spend = spending!.spends.find(({ resource_id }) => resource_id === poolId);
    return reached === undefined || !spend
        ? `${sum} Working out the average.`
        : `${sum} The average, ${spend.healing}, would reach ${reached}.`;
}

const styles = StyleSheet.create({
    pools: { marginBottom: 11 },
    count: {
        flex: 1,
        fontFamily: fonts.bold,
        textAlign: 'center',
        color: colors.structural,
    },
    note: { marginTop: 10 },
});
