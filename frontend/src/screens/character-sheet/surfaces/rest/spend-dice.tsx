import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { HitDiceSpend, ShortRestPreview } from '@/api/character-sheet-writes';
import { SecondaryButton } from '@/components/buttons';
import { Block } from '@/components/sheet-blocks/block';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { PadSwitch } from '@/components/sheet-containers/pad-switch';
import { countDice, isRolled, type Rest } from '@/hooks/use-rest';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts } from '@/theme';

import { diceText, type DicePool } from './roll';
import { Row } from './row';
import { StepPair } from './step-pair';
import { restStyles } from './styles';
import type { Roll } from './use-roll';

type SpendDiceProps = { rest: Rest; roll: Roll; onFocusLost: () => void };

/**
 * Chooses how many hit dice to spend, and from which pool when there are several, then offers to roll
 * them. The dice left come from the sheet, so they can still be chosen when a preview fails.
 *
 * @param props.rest - The rest being planned.
 * @param props.roll - Opens the roll over Rest.
 * @param props.onFocusLost - Moves focus on when the control that has it goes, or can't be pressed.
 */
export function SpendDice({ rest, roll, onFocusLost }: SpendDiceProps) {
    const { fontScale } = useWindowDimensions();
    const fontSize = 36 * useTextScale(1.25);
    const { spends, dicePools } = rest;
    const pools = rest.sheet.resources.filter(({ kind }) => kind === 'hit_dice');
    const pool =
        pools.find(({ id }) => id === rest.poolId) ??
        pools.find((one) => one.current > 0) ??
        pools[0];
    if (!pool) return null;

    const diceOf = (id: string) => dicePools.find((one) => one.resource_id === id);
    const nameOf = (name: string) => name.replace(/ hit dice$/i, '');
    const left = ({ current, maximum }: typeof pool) =>
        maximum === null ? `${current} left` : `${current} of ${maximum} left`;
    const dice = diceOf(pool.id);
    const count = countDice(spends, pool.id);
    const unrolled = spends.find((one) => one.resource_id === pool.id && !isRolled(one));
    const canRaise = count < pool.current && dice?.die !== null;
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
                                nameOf(one.name),
                                diceOf(one.id)?.die && `d${diceOf(one.id)!.die}`,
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
                    : explainDice(rest, dice, unrolled, count)}
            </Text>
            {unrolled && dice && (
                <KeepsFocus onLost={onFocusLost} style={styles.pair}>
                    {(['app', 'table'] as const).map((source) => {
                        const label =
                            source === 'app'
                                ? `Roll ${diceText(unrolled.count, dice)}`
                                : 'I rolled';
                        return (
                            <SecondaryButton
                                key={source}
                                {...roll.opener(unrolled, dice, source)}
                                size="large"
                                label={label}
                                aria-label={label}
                                style={[styles.pairButton, { flexBasis: PAIR_WIDTH * fontScale }]}
                            />
                        );
                    })}
                </KeepsFocus>
            )}
            {spends.some(isRolled) && (
                <View style={styles.rolls}>
                    {spends.map((spend, index) => {
                        const from = diceOf(spend.resource_id);
                        if (!isRolled(spend) || !from) return null;

                        const owner = pools.length > 1 ? `${nameOf(from.name)} ` : '';
                        const name = owner + diceText(spend.count, from);
                        const rolled = listText(spend.faces ?? [spend.total!]);
                        const healing = rest.isCurrent ? spendIn(rest, spend)?.healing : undefined;
                        // One die with nothing added heals what it shows.
                        const isSame = healing === undefined || String(healing) === rolled;
                        return (
                            <Row
                                key={index}
                                testID="rolled-row"
                                name={name}
                                detail={`Rolled ${rolled}${isSame ? '' : `, for ${healing}`}`}
                            >
                                <KeepsFocus onLost={onFocusLost}>
                                    <SecondaryButton
                                        {...roll.opener(spend, from, null)}
                                        size="large"
                                        label="Change"
                                        aria-label={`Change ${name}, rolled ${rolled}`}
                                    />
                                </KeepsFocus>
                            </Row>
                        );
                    })}
                </View>
            )}
        </Block>
    );
}

/** What Rails says of one spend, which its preview lists in the order they were sent. */
function spendIn({ preview, spends }: Rest, spend: HitDiceSpend) {
    return (preview as ShortRestPreview | undefined)?.spending?.spends[spends.indexOf(spend)];
}

/** Writes a list, such as `6, 5 and 3`. */
function listText(values: number[]): string {
    const last = values.at(-1)!;
    return values.length === 1 ? String(last) : `${values.slice(0, -1).join(', ')} and ${last}`;
}

/**
 * Says what the chosen dice from one pool would do.
 *
 * @param rest - The rest being planned.
 * @param pool - The pool they're from, or undefined until Rails has answered.
 * @param unrolled - The dice without a roll, if there are any.
 * @param count - How many dice are chosen, rolled or not.
 */
function explainDice(
    rest: Rest,
    pool: DicePool | undefined,
    unrolled: HitDiceSpend | undefined,
    count: number,
): string {
    if (!pool) return 'Each die heals what it rolls, plus the Constitution modifier.';
    const { die, modifier } = pool;
    if (die === null) return "The size of this die isn't recorded, so it can't be spent.";

    if (count === 0) {
        return modifier === 0
            ? `Each d${die} heals what it rolls.`
            : `Each d${die} heals what it rolls ${modifier < 0 ? '−' : '+'} ${Math.abs(
                  modifier,
              )}, the Constitution modifier.`;
    }
    if (!unrolled) {
        const rolls = rest.spends.filter((one) => one.resource_id === pool.resource_id);
        return `Taking a die away clears ${rolls.length === 1 ? 'this roll' : 'these rolls'}.`;
    }

    const dice = diceText(unrolled.count, pool);
    const sum =
        modifier === 0
            ? `${dice}, and a Constitution modifier of 0 adds nothing.`
            : `${dice}, because each die ${
                  modifier < 0 ? 'takes off' : 'adds'
              } the Constitution modifier.`;
    if (rest.error) return sum;

    const reached = rest.preview?.changes.find(({ kind }) => kind === 'hit_points')?.after;
    const spend = spendIn(rest, unrolled);
    return !rest.isCurrent || reached === undefined || !spend
        ? `${sum} Working out the average.`
        : `${sum} The average, ${spend.healing}, would reach ${reached}.`;
}

/** The room each of the pair gets at normal text size, in points. Enlarged text stacks them. */
const PAIR_WIDTH = 140;

const styles = StyleSheet.create({
    pools: { marginBottom: 11 },
    count: {
        flex: 1,
        fontFamily: fonts.bold,
        textAlign: 'center',
        color: colors.structural,
    },
    note: { marginTop: 10 },
    pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
    rolls: { marginTop: 14 },
    pairButton: { flexGrow: 1, flexShrink: 0, maxWidth: '100%' },
});
