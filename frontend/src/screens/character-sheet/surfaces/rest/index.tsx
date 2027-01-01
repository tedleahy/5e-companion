import { useEffect, useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { firstName, hitPoints } from '@/characters/display';
import { PrimaryButton } from '@/components/buttons';
import { HitPoints } from '@/components/hit-points';
import { Block } from '@/components/sheet-blocks/block';
import { PadSwitch, type PadSwitchRef } from '@/components/sheet-containers/pad-switch';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useRest, type Rest } from '@/hooks/use-rest';
import { colors, typography } from '@/theme';

import { KeepsFocus } from './keeps-focus';
import { describeRestFailure } from './rest-failure';
import { RestStrips } from './rest-strips';
import { SpendDice } from './spend-dice';
import { restStyles } from './styles';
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

/**
 * Plans a short or long rest and shows everything it would change, as Rails works it out. Nothing is
 * saved until the player takes the rest, which closes it.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 * @param props.onClose - Closes the screen.
 */
export function RestPad({ sheet, onClose }: SurfaceProps) {
    const rest = useRest(sheet);
    const lengthRef = useRef<PadSwitchRef>(null);
    const isPhone = useBreakpoint() === 'phone';
    // The switch is the one control that's always here.
    const focusLength = () => lengthRef.current?.focus();
    const isLong = rest.length === 'long';

    return (
        <SheetSurface
            phone="push"
            title="Rest"
            subtitle={sheet.name}
            headerExtra={
                <View style={styles.header}>
                    <PadSwitch
                        ref={lengthRef}
                        role="tablist"
                        label="Rest length"
                        options={LENGTHS}
                        value={rest.length}
                        onChange={rest.setLength}
                        optionWidth={66}
                        onPlate
                    />
                    {isPhone && <CurrentHitPoints sheet={sheet} />}
                </View>
            }
            footer={(dismiss) => (
                <TakeRest rest={rest} dismiss={dismiss} onFocusLost={focusLength} />
            )}
            onClose={onClose}
        >
            <RestStrips rest={rest} onFocusLost={focusLength} />
            {!isLong && <SpendDice rest={rest} onFocusLost={focusLength} />}
            {isLong && sheet.exhaustion_level > 0 && (
                <KeepsFocus onLost={focusLength}>
                    <Block title="Food and drink" headingLevel={3}>
                        <Text style={[restStyles.note, styles.question]}>
                            Did {firstName(sheet.name)} have enough of both today? With them, a long
                            rest lowers exhaustion by one level.
                        </Text>
                        <PadSwitch
                            role="radiogroup"
                            label="Had food and drink"
                            options={ANSWERS}
                            value={
                                rest.ateAndDrank === null ? null : rest.ateAndDrank ? 'yes' : 'no'
                            }
                            onChange={(answer) => rest.answer(answer === 'yes')}
                            optionWidth={60}
                            outlined
                        />
                    </Block>
                </KeepsFocus>
            )}
            <WhatChanges rest={rest} onFocusLost={focusLength} />
            {isLong && rest.preview && <AfterWaking sheet={sheet} />}
        </SheetSurface>
    );
}

/** The character's hit points on the plate, which a phone's push covers. */
function CurrentHitPoints({ sheet }: { sheet: CharacterSheet }) {
    const isShort = useWindowDimensions().height < 480;
    // A short window needs the room for the rest itself.
    if (isShort) return null;

    return (
        <View style={styles.hitPoints}>
            <View style={styles.meter}>
                <HitPoints display={hitPoints(sheet.hit_points)} />
            </View>
            {sheet.hit_points.temporary > 0 && <View aria-hidden style={styles.temporary} />}
        </View>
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

type TakeRestProps = { rest: Rest; dismiss: () => void; onFocusLost: () => void };

/** The action at the foot, which says why it's held, and closes the screen once the rest is saved. */
function TakeRest({ rest, dismiss, onFocusLost }: TakeRestProps) {
    const held = heldBecause(rest);
    const canTake = held === null && rest.isCurrent && rest.preview?.needs.length === 0;

    // Here, because a resize while it saves brings another way to dismiss.
    const { isTaken } = rest;
    useEffect(() => {
        if (isTaken) dismiss();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- closes once
    }, [isTaken]);

    return (
        <KeepsFocus works={canTake} onLost={onFocusLost}>
            <PrimaryButton
                label={held ?? `Take a ${rest.length} rest`}
                disabled={!canTake}
                onPress={() => void rest.take()}
            />
        </KeepsFocus>
    );
}

/** Why the rest can't be taken yet, or null when it can or a strip already says so. */
function heldBecause(rest: Rest): string | null {
    const { failure, sheet, isCurrent, preview, error } = rest;
    if (rest.isResting) return 'Resting';
    if (failure && describeRestFailure(failure, sheet, isCurrent).mayBeTaken) {
        return 'Dismiss the warning first';
    }

    const unrolled = rest.spends.reduce((sum, { count }) => sum + count, 0);
    if (rest.length === 'short' && unrolled > 0) {
        return `Roll or enter ${unrolled} hit ${unrolled === 1 ? 'die' : 'dice'}`;
    }
    if (error) return null;
    if (rest.ateAndDrank === null && preview?.needs.includes('food_and_drink')) {
        return 'Answer food and drink first';
    }
    return isCurrent ? null : 'Working out the rest';
}

const styles = StyleSheet.create({
    header: { gap: 13 },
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
