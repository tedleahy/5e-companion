import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Money } from '@/api/character-sheet';
import { firstName } from '@/characters/display';
import { AmountPad, readAmount } from '@/components/amount-pad';
import { Block } from '@/components/sheet-blocks/block';
import { COINS, CoinTiles } from '@/components/sheet-blocks/coin-tiles';
import { PadSwitch } from '@/components/sheet-containers/pad-switch';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useCharacterWriter } from '@/hooks/use-character-writer';
import { colors, fonts, offsetShadow } from '@/theme';

import { MoneyFailures } from './money-failures';

import type { SurfaceProps } from '.';

type Coin = keyof Money;

const COIN_OPTIONS = COINS.map(([key, label]) => ({ key, label }));
const KINDS = [
    { key: 'gain', label: 'Gain' },
    { key: 'spend', label: 'Spend' },
] as const;
const QUICK_AMOUNTS = [1, 5, 10, 50];

/**
 * Gains or spends one kind of coin at a time. It stays open after saving, on the new balance, so that
 * several coins can be changed in one visit.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 * @param props.control - The coin to start on, which is the tile that opened it.
 * @param props.onClose - Closes the pad.
 */
export function MoneyPad({ sheet, control, onClose }: SurfaceProps) {
    const [coin, setCoin] = useState(control as Coin);
    const [kind, setKind] = useState<'gain' | 'spend'>('spend');
    // One for each coin, so that saving one can't clear what's been entered for another meanwhile.
    const [texts, setTexts] = useState<Partial<Record<Coin, string>>>({});
    const [{ saving }, writer] = useCharacterWriter(sheet.id);
    const isPhone = useBreakpoint() === 'phone';

    // The player has seen them by now. One that comes later shows on Gear.
    useEffect(
        () => () => COINS.forEach(([each]) => writer.dismissFailure(`money/${each}`)),
        [writer],
    );

    const text = texts[coin] ?? '';
    const amount = readAmount(text);
    const balance = sheet.money[coin];
    const isSaving = saving[`money/${coin}`] !== undefined;
    const isOutOfRange = amount === null || (amount === 0 && text !== '');
    const isOverspend = kind === 'spend' && amount !== null && amount > balance;
    const [, coinLabel] = COINS.find(([key]) => key === coin)!;
    const verb = kind === 'gain' ? 'Gain' : 'Spend';

    const apply = async (sent: number) => {
        const { lock_version } = sheet;
        const saved = await writer.submit('money', { lock_version, kind, coin, amount: sent });
        if (!saved) return;
        // Unless the player has changed it since.
        setTexts((now) => (now[coin] === text ? { ...now, [coin]: '' } : now));
    };

    return (
        <SheetSurface
            phone="push"
            title={coinLabel}
            subtitle={sheet.name}
            headerExtra={
                <PadSwitch
                    role="tablist"
                    label="Coin"
                    options={COIN_OPTIONS}
                    value={coin}
                    onChange={setCoin}
                    optionWidth={54}
                    onPlate
                />
            }
            onClose={onClose}
        >
            <View style={styles.card}>
                <PadSwitch
                    role="radiogroup"
                    label="Gain or spend"
                    options={KINDS}
                    value={kind}
                    onChange={setKind}
                    optionWidth={40}
                />
                <AmountPad
                    label={`${coinLabel} amount`}
                    text={text}
                    onChangeText={(next) => setTexts((now) => ({ ...now, [coin]: next }))}
                    quickAmounts={QUICK_AMOUNTS}
                    note={
                        amount ? (
                            <>
                                <Text style={styles.count}>{balance}</Text> {coin} becomes{' '}
                                <Text style={styles.count}>
                                    {kind === 'gain' ? balance + amount : balance - amount}
                                </Text>
                                . The other coins stay as they are.
                            </>
                        ) : (
                            <>
                                {firstName(sheet.name)} has{' '}
                                <Text style={styles.count}>{balance}</Text> {coin}.
                            </>
                        )
                    }
                    problem={
                        isOutOfRange
                            ? 'Enter a whole number from 1 to 999,999.'
                            : isOverspend
                              ? `Only ${balance} ${coin} to spend.`
                              : null
                    }
                    action={
                        isSaving
                            ? 'Saving'
                            : amount
                              ? `${verb} ${amount} ${coin}`
                              : 'Enter an amount'
                    }
                    onApply={amount && !isOverspend && !isSaving ? () => void apply(amount) : null}
                >
                    <MoneyFailures sheet={sheet} />
                </AmountPad>
            </View>
            {isPhone && (
                <Block title="All coins" headingLevel={3}>
                    <CoinTiles money={sheet.money} onSelect={setCoin} />
                </Block>
            )}
        </SheetSurface>
    );
}

const styles = StyleSheet.create({
    card: {
        gap: 11,
        padding: 12,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    count: { fontFamily: fonts.bold },
});
