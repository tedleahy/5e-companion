import { useEffect, useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { firstName, hitPoints } from '@/characters/display';
import { PrimaryButton } from '@/components/buttons';
import { HitPoints } from '@/components/hit-points';
import { Block } from '@/components/sheet-blocks/block';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { PadSwitch, type PadSwitchRef } from '@/components/sheet-containers/pad-switch';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { isRolled, useRest, type Rest } from '@/hooks/use-rest';
import { colors, typography } from '@/theme';

import { describeRestFailure } from './rest-failure';
import { RestStrips } from './rest-strips';
import { RollPad } from './roll-pad';
import { SpendDice } from './spend-dice';
import { restStyles } from './styles';
import { MIN_TALL_HEIGHT, useIsCramped } from './use-is-cramped';
import { useRoll } from './use-roll';
import { WhatChanges } from './what-changes';

import type { SurfaceProps } from '..';

const LENGTHS = [
    { key: 'short', label: 'Short rest' },
    { key: 'long', label: 'Long rest' },
] as const;
const ANSWERS = [
    { key: 'yes', label: 'Yes' },
    { key: 'no', label: 'No' },
] as const;

/** What fits beside the title in a cramped window. */
const SHORT_LENGTHS = [
    { key: 'short', label: 'Short' },
    { key: 'long', label: 'Long' },
] as const;
/**
 * Plans a short or long rest and shows everything it would change, as Rails works it out. Nothing is
 * saved until the player takes the rest, which closes it.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 * @param props.onClose - Closes the screen.
 */
export function RestPad({ sheet, onClose }: SurfaceProps) {
    const rest = useRest(sheet);
    const roll = useRoll(rest);
    const lengthRef = useRef<PadSwitchRef>(null);
    const isPhone = useBreakpoint() === 'phone';
    const isShort = useWindowDimensions().height < MIN_TALL_HEIGHT;
    const isCramped = useIsCramped();
    const isLong = rest.length === 'long';
    // The one control that's always here.
    const focusSwitch = () => lengthRef.current?.focus();

    return (
        <SheetSurface
            phone="push"
            title="Rest"
            subtitle={sheet.name}
            headerExtra={
                <View style={[styles.header, isShort && styles.headerShort]}>
                    <PadSwitch
                        ref={lengthRef}
                        role="tablist"
                        label="Rest length"
                        options={isCramped ? SHORT_LENGTHS : LENGTHS}
                        value={rest.length}
                        onChange={rest.setLength}
                        optionWidth={isCramped ? 38 : 66}
                        onPlate
                    />
                    {isPhone && <CurrentHitPoints sheet={sheet} isShort={isShort} />}
                </View>
            }
            footer={(dismiss) => (
                <TakeRest rest={rest} dismiss={dismiss} onFocusLost={focusSwitch} />
            )}
            onClose={onClose}
            nested={
                roll.draft && (
                    <RollPad rest={rest} roll={roll} draft={roll.draft} onFocusLost={focusSwitch} />
                )
            }
        >
            <RestStrips rest={rest} onFocusLost={focusSwitch} />
            {!isLong && <SpendDice rest={rest} roll={roll} onFocusLost={focusSwitch} />}
            {isLong && sheet.exhaustion_level > 0 && (
                <FoodAndDrink rest={rest} onFocusLost={focusSwitch} />
            )}
            <WhatChanges rest={rest} onFocusLost={focusSwitch} />
            {isLong && rest.preview && <AfterWaking sheet={sheet} />}
        </SheetSurface>
    );
}

/** The character's hit points, whose plate a phone's push covers. */
function CurrentHitPoints({ sheet, isShort }: { sheet: CharacterSheet; isShort: boolean }) {
    const display = hitPoints(sheet.hit_points);
    // The meter's height is better spent on the rest itself.
    if (isShort) {
        const { current, rest } = display.line;
        return (
            <Text style={[typography.hitPointLine, styles.hitPointLine]}>
                {current}
                {rest}
            </Text>
        );
    }

    return (
        <View style={styles.hitPoints}>
            <View style={styles.meter}>
                <HitPoints display={display} />
            </View>
            {sheet.hit_points.temporary > 0 && <View aria-hidden style={styles.temporary} />}
        </View>
    );
}

type RestPartProps = {
    rest: Rest;
    /** Gives focus to a control that stays, when the one that has it goes or stops working. */
    onFocusLost: () => void;
};

/** Asks what decides whether a long rest lowers exhaustion. It starts unanswered. */
function FoodAndDrink({ rest: { sheet, ateAndDrank, answer }, onFocusLost }: RestPartProps) {
    return (
        <KeepsFocus onLost={onFocusLost}>
            <Block title="Food and drink" headingLevel={3}>
                <Text style={[restStyles.note, styles.question]}>
                    Did {firstName(sheet.name)} have enough of both today? With them, a long rest
                    lowers exhaustion by one level.
                </Text>
                <PadSwitch
                    role="radiogroup"
                    label="Had food and drink"
                    options={ANSWERS}
                    value={ateAndDrank === null ? null : ateAndDrank ? 'yes' : 'no'}
                    onChange={(key) => answer(key === 'yes')}
                    optionWidth={60}
                    outlined
                />
            </Block>
        </KeepsFocus>
    );
}

/** Reminds those who prepare spells that they can change them now. */
function AfterWaking({ sheet }: { sheet: CharacterSheet }) {
    const classes = sheet.spellcasting.filter(({ preparation }) => preparation);
    if (classes.length === 0) return null;

    return (
        <Block title="After waking" headingLevel={3}>
            <Text style={[typography.rowName, styles.prepared]}>Prepared spells</Text>
            {classes.map(({ id, name, preparation }) => {
                const { prepared, limit } = preparation!;
                const count = limit === null ? prepared : `${prepared} of ${limit}`;
                return (
                    <Text key={id} style={[typography.rowSummary, styles.reminder]}>
                        A {name.toLowerCase()} can change them after a long rest. {count} now.
                    </Text>
                );
            })}
        </Block>
    );
}

/** The action at the foot, which says why it's held, and closes the screen once the rest is saved. */
function TakeRest({ rest, dismiss, onFocusLost }: RestPartProps & { dismiss: () => void }) {
    const isCramped = useIsCramped();
    const held = heldBecause(rest, isCramped);
    const canTake = held === null && rest.isCurrent;

    // Here, because a resize while it saves brings another way to dismiss.
    const { isTaken } = rest;
    useEffect(() => {
        if (isTaken) dismiss();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- closes once
    }, [isTaken]);

    return (
        <KeepsFocus works={canTake} onLost={onFocusLost}>
            <PrimaryButton
                size={isCramped ? 'medium' : 'large'}
                label={held ?? `Take a ${rest.length} rest`}
                disabled={!canTake}
                onPress={() => void rest.take()}
            />
        </KeepsFocus>
    );
}

/**
 * Why the rest can't be taken yet, or null when it can or a strip already says so.
 *
 * @param rest - The rest being planned.
 * @param isCramped - Whether to keep to what fits on one line of large text.
 */
function heldBecause(rest: Rest, isCramped: boolean): string | null {
    const { failure, sheet, isCurrent, preview, error } = rest;
    if (rest.isResting) return 'Resting';
    if (failure && describeRestFailure(failure, sheet, isCurrent).mayBeTaken) {
        return 'Dismiss the warning';
    }

    const unrolled = rest.spends.reduce(
        (sum, spend) => sum + (isRolled(spend) ? 0 : spend.count),
        0,
    );
    if (rest.length === 'short' && unrolled > 0) {
        return `Roll or enter ${unrolled} hit ${unrolled === 1 ? 'die' : 'dice'}`;
    }
    if (error) return null;
    if (rest.ateAndDrank === null && preview?.needs.includes('food_and_drink')) {
        return isCramped ? 'Answer food and drink' : 'Answer food and drink first';
    }
    return isCurrent ? null : 'Working out the rest';
}

const styles = StyleSheet.create({
    header: { gap: 13 },
    headerShort: { gap: 6 },
    hitPointLine: { color: colors.onStructural },
    hitPoints: {
        flexDirection: 'row',
        gap: 13,
        paddingVertical: 9,
        paddingHorizontal: 10,
        backgroundColor: colors.card,
    },
    meter: { flex: 1 },
    temporary: { width: 40, height: 13, backgroundColor: colors.overprint },
    question: { marginBottom: 10 },
    prepared: { color: colors.text },
    reminder: { marginTop: 1, color: colors.dim },
});
