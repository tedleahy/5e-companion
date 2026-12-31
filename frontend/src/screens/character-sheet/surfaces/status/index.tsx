import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import type { ConditionEffect, EndChoice, StandardConditionKey } from '@/api/character-sheet';
import type { WriteTarget } from '@/api/character-writer';
import { SecondaryButton } from '@/components/buttons';
import { FocusKeeper } from '@/components/focus-keeper';
import { GroupLabel } from '@/components/sheet-blocks/block';
import { focusView } from '@/components/sheet-containers/focus';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { colors, fonts } from '@/theme';

import type { SurfaceProps } from '..';

import { ConditionGrid, isHeld } from './condition-grid';
import { DangerButton } from './danger-button';
import { EffectRow } from './effect-row';
import { EndChoices } from './end-choices';
import { InspirationRow } from './inspiration-row';
import { CONCENTRATION_ENDERS, STANDARD_CONDITIONS } from './standard-conditions';
import { StatusFailure } from './status-failure';
import { StepperRow } from './stepper-row';
import { useStatus } from './use-status';

const MAX_EXHAUSTION = 6;

/**
 * Changes a character's inspiration, conditions, concentration and exhaustion. Each change is saved as
 * it's made.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 * @param props.onClose - Closes the pad.
 */
export function StatusPad({ sheet, onClose }: SurfaceProps) {
    const status = useStatus(sheet);
    const { conditions, concentration, exhaustion } = status;
    /** The effect whose row is open. */
    const [openId, setOpenId] = useState<string | null>(null);
    const isPhone = useBreakpoint() === 'phone';
    const bodyRef = useRef<ViewInstance | null>(null);
    const toggles = useRef<Partial<Record<string, ViewInstance | null>>>({});
    const inspirationRef = useRef<ViewInstance | null>(null);
    const lowerRef = useRef<ViewInstance | null>(null);
    const raiseRef = useRef<ViewInstance | null>(null);

    const effectsOf = (key?: string) =>
        conditions.find((condition) => condition.key === key)?.effects ?? [];

    /**
     * Moves focus off a control that's about to go, or can't be pressed any more. It goes to its
     * condition's button if that can be pressed, and to exhaustion if not.
     */
    const leaveControl = (conditionKey?: string, leaving: ConditionEffect[] = []) => {
        const left = effectsOf(conditionKey).filter((effect) => !leaving.includes(effect));
        const button = conditionKey && !isHeld(left) && toggles.current[conditionKey];
        const stepper = exhaustion < MAX_EXHAUSTION ? raiseRef : lowerRef;
        focusView(button || stepper.current);
    };

    const add = async (key: StandardConditionKey) => {
        const added = await status.addCondition(key);
        if (added) setOpenId(added);
    };
    const toggle = (key: StandardConditionKey) => {
        const effects = effectsOf(key);
        if (effects.length === 0) return void add(key);

        const own = effects.filter(({ source }) => source === 'player');
        if (own.length < effects.length) leaveControl(key, own);
        own.forEach(({ id }) => status.removeEffect(id));
    };

    const rows = conditions.flatMap(({ key, name, effects }) =>
        effects.map((effect) => ({ key, name, effect })),
    );
    // One condition that its button in the grid can remove needs no row to tell it from others.
    const single =
        rows.length === 1 &&
        rows[0].effect.source === 'player' &&
        STANDARD_CONDITIONS.some(({ key }) => key === rows[0].key)
            ? rows[0]
            : null;

    /** The failures beside one control, by its target, or under the grid when that has gone. */
    const failuresAt = (place: WriteTarget | 'grid') => {
        const shownTargets = [
            'status/inspiration',
            'status/exhaustion',
            ...rows.map(({ effect }) => `status/effects/${effect.id}`),
            concentration && `status/effects/${concentration.effect_id}`,
        ];
        return status.failures
            .filter(({ target }) => (shownTargets.includes(target) ? target : 'grid') === place)
            .map(({ target, conditionKey, text, retry, dismiss }) => {
                // The strip goes with its button, so focus goes to what the change was to.
                const leaveStrip = () =>
                    target === 'status/inspiration'
                        ? focusView(inspirationRef.current)
                        : leaveControl(conditionKey);
                return (
                    <StatusFailure
                        key={target}
                        failure={text}
                        onRetry={() => {
                            leaveStrip();
                            if (target.startsWith('status/conditions/')) {
                                void add(conditionKey as StandardConditionKey);
                            } else retry();
                        }}
                        onDismiss={() => {
                            leaveStrip();
                            dismiss();
                        }}
                    />
                );
            });
    };

    const endChoices = (name: string, { id, ends }: ConditionEffect, isInset = false) => (
        <EndChoices
            name={name}
            // Only something other than the player's own ends automatically.
            ends={ends as EndChoice}
            inset={isInset}
            onChange={(next) => status.setEnd(id, next)}
        />
    );
    const countDown = (key: string, name: string, effect: ConditionEffect) => {
        const { id, source, ends } = effect;
        return (
            source === 'player' &&
            ends.kind === 'rounds' && (
                <SecondaryButton
                    size="medium"
                    label="Count down"
                    aria-label={`Count down ${name}`}
                    onPress={() => {
                        if (ends.rounds === 1) leaveControl(key, [effect]);
                        status.countDown(id, ends.rounds);
                    }}
                />
            )
        );
    };
    const inset = isPhone && styles.inset;

    return (
        <SheetSurface phone="sheet" title="Status" subtitle={sheet.name} onClose={onClose}>
            <FocusKeeper within={bodyRef} onFocusRemoved={() => leaveControl()}>
                <View ref={bodyRef} style={[styles.body, isPhone && styles.phoneBody]}>
                    <View style={inset}>
                        <InspirationRow
                            ref={inspirationRef}
                            checked={status.inspiration}
                            onChange={status.setInspiration}
                        />
                        {failuresAt('status/inspiration')}
                    </View>
                    <ConditionGrid
                        conditions={conditions}
                        isAdding={status.isAdding}
                        onToggle={toggle}
                        buttonRef={(key, view) => {
                            toggles.current[key] = view;
                        }}
                    />
                    {failuresAt('grid')}
                    {single ? (
                        <View style={styles.single}>
                            {endChoices(single.name, single.effect, isPhone)}
                            <View style={inset}>
                                {countDown(single.key, single.name, single.effect)}
                            </View>
                            {failuresAt(`status/effects/${single.effect.id}`)}
                        </View>
                    ) : (
                        rows.length > 0 && (
                            <View style={inset}>
                                <GroupLabel first>Active conditions</GroupLabel>
                                {rows.map(({ key, name, effect }, index) => (
                                    <EffectRow
                                        key={effect.id}
                                        name={name}
                                        effect={effect}
                                        ruled={index > 0}
                                        expanded={
                                            effect.source === 'player' && effect.id === openId
                                        }
                                        onToggle={() =>
                                            setOpenId(effect.id === openId ? null : effect.id)
                                        }
                                        countDown={countDown(key, name, effect)}
                                        failure={failuresAt(`status/effects/${effect.id}`)}
                                    >
                                        {endChoices(name, effect)}
                                        <DangerButton
                                            label={`Remove ${name}`}
                                            onPress={() => {
                                                leaveControl(key, [effect]);
                                                status.removeEffect(effect.id);
                                            }}
                                        />
                                    </EffectRow>
                                ))}
                            </View>
                        )
                    )}
                    {concentration && (
                        <View style={[styles.concentration, inset]}>
                            <Text style={styles.note}>
                                <Text style={styles.lead}>
                                    Concentrating on {concentration.name}.
                                </Text>{' '}
                                {CONCENTRATION_ENDERS} would end it.
                            </Text>
                            <DangerButton
                                label="End concentration"
                                onPress={() => {
                                    leaveControl();
                                    status.endConcentration(concentration.effect_id);
                                }}
                            />
                            {failuresAt(`status/effects/${concentration.effect_id}`)}
                        </View>
                    )}
                    <StepperRow
                        label="Exhaustion"
                        value={exhaustion}
                        min={0}
                        max={MAX_EXHAUSTION}
                        lowerLabel="Lower exhaustion"
                        raiseLabel="Raise exhaustion"
                        inset={isPhone}
                        suffix={`of ${MAX_EXHAUSTION}`}
                        lowerRef={(view) => {
                            lowerRef.current = view;
                        }}
                        raiseRef={(view) => {
                            raiseRef.current = view;
                        }}
                        onChange={status.setExhaustion}
                    />
                    {failuresAt('status/exhaustion')}
                </View>
            </FocusKeeper>
        </SheetSurface>
    );
}

const styles = StyleSheet.create({
    body: { gap: 12 },
    phoneBody: { gap: 9 },
    // A phone's rows are set in from the edges of the grid. In a panel they line up with it.
    inset: { paddingHorizontal: 8 },
    single: { gap: 11 },
    concentration: { gap: 10 },
    note: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 16.5, color: colors.dim },
    lead: { fontFamily: fonts.bold },
});
