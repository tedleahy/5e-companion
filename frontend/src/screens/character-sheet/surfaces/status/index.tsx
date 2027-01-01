import { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import type { ConditionEffect, EndChoice, StandardConditionKey } from '@/api/character-sheet';
import { DangerButton, SecondaryButton } from '@/components/buttons';
import { GroupLabel } from '@/components/sheet-blocks/block';
import { focusView } from '@/components/sheet-containers/focus';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { colors, fonts } from '@/theme';

import type { SurfaceProps } from '..';

import { ConditionGrid, isHeld } from './condition-grid';
import { EffectRow } from './effect-row';
import { allEffects, effectsOf, type NamedEffect } from './effects';
import { EndChoices } from './end-choices';
import { InspirationRow } from './inspiration-row';
import { CONCENTRATION_ENDERS, STANDARD_CONDITIONS } from './standard-conditions';
import { StatusFailures } from './status-failures';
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
    /** The effect whose row is open. */
    const [openId, setOpenId] = useState<string | null>(null);
    const status = useStatus(sheet, setOpenId);
    const { conditions, concentration, exhaustion } = status;
    const isPhone = useBreakpoint() === 'phone';
    // A control that has gone asks for focus to move as things were before it went.
    const latest = useRef({ status, isPhone });
    useLayoutEffect(() => {
        latest.current = { status, isPhone };
    });
    const toggles = useRef<Partial<Record<string, ViewInstance | null>>>({});
    const inspirationRef = useRef<ViewInstance | null>(null);
    const exhaustionRef = useRef<{ focus: () => void }>(null);

    /**
     * Moves focus off a control that's about to go, or can't be pressed any more. It goes to its
     * condition's button if that can be pressed, and to exhaustion if not.
     *
     * `KeepsFocus` only sees keyboard focus. On a phone neither a tap nor TalkBack gives a control that, so
     * those that go when pressed call this too.
     */
    const leaveControl = (conditionKey = '', leaving: ConditionEffect[] = []) => {
        // Crossing 720 replaces every control, and the new container takes focus.
        if (latest.current.isPhone !== isPhone) return;
        const left = effectsOf(latest.current.status, conditionKey).filter(
            (one) => !leaving.includes(one),
        );
        const button = !isHeld(left) && toggles.current[conditionKey];
        if (button) focusView(button);
        else exhaustionRef.current?.focus();
    };

    const toggle = (key: StandardConditionKey) => {
        const effects = effectsOf(status, key);
        if (effects.length === 0) return status.addCondition(key);

        effects
            .filter(({ source }) => source === 'player')
            .forEach(({ id }) => status.removeEffect(id));
    };

    const rows = allEffects(status);
    // One condition that its button in the grid can remove needs no row to tell it from others.
    const single =
        rows.length === 1 &&
        rows[0].effect.source === 'player' &&
        STANDARD_CONDITIONS.some(({ key }) => key === rows[0].key)
            ? rows[0]
            : null;

    const failuresOf = (place: string) => status.failures.filter(({ target }) => target === place);
    const strips = (failures: typeof status.failures) => (
        <StatusFailures failures={failures} focusControl={leaveControl} />
    );
    const effectFailures = (id: string) => strips(failuresOf(`status/effects/${id}`));
    const effectIds = [concentration?.effect_id, ...rows.map(({ effect }) => effect.id)];
    // For effects that have gone, and their rows with them.
    const withoutRow = status.failures.filter(
        ({ target }) =>
            target.startsWith('status/effects/') &&
            !effectIds.some((id) => target === `status/effects/${id}`),
    );

    const endChoices = ({ key, name, effect: { id, ends } }: NamedEffect, isInset = false) => (
        <EndChoices
            name={name}
            // Only something other than the player's own ends automatically.
            ends={ends as EndChoice}
            inset={isInset}
            onChange={(next) => status.setEnd(id, next)}
            onFocusLost={() => leaveControl(key)}
        />
    );
    const countDown = ({ key, name, effect }: NamedEffect) => {
        const { id, source, ends } = effect;
        return (
            source === 'player' &&
            ends.kind === 'rounds' && (
                <KeepsFocus onLost={() => leaveControl(key)}>
                    <SecondaryButton
                        size="medium"
                        label="Count down"
                        aria-label={`Count down ${name}`}
                        onPress={() => {
                            if (ends.rounds === 1) leaveControl(key, [effect]);
                            status.countDown(id, ends.rounds);
                        }}
                    />
                </KeepsFocus>
            )
        );
    };
    const inset = isPhone && styles.inset;

    return (
        <SheetSurface phone="sheet" title="Status" subtitle={sheet.name} onClose={onClose}>
            <View style={[styles.body, isPhone && styles.phoneBody]}>
                <View style={inset}>
                    <InspirationRow
                        ref={inspirationRef}
                        checked={status.inspiration}
                        onChange={status.setInspiration}
                    />
                    <StatusFailures
                        failures={failuresOf('status/inspiration')}
                        focusControl={() => focusView(inspirationRef.current)}
                    />
                </View>
                <ConditionGrid
                    conditions={conditions}
                    isAdding={status.isAdding}
                    onToggle={toggle}
                    buttonRef={(key, view) => {
                        toggles.current[key] = view;
                    }}
                    onFocusLost={() => leaveControl()}
                    renderFailure={(key) => strips(failuresOf(`status/conditions/${key}`))}
                />
                {strips(withoutRow)}
                {single ? (
                    <KeepsFocus onLost={() => leaveControl(single.key)} style={styles.single}>
                        {endChoices(single, isPhone)}
                        <View style={inset}>{countDown(single)}</View>
                        {effectFailures(single.effect.id)}
                    </KeepsFocus>
                ) : (
                    rows.length > 0 && (
                        <View style={inset}>
                            <GroupLabel first>Active conditions</GroupLabel>
                            {rows.map((row, index) => {
                                const { key, name, effect } = row;
                                return (
                                    <EffectRow
                                        key={effect.id}
                                        onFocusLost={() => leaveControl(key)}
                                        name={name}
                                        effect={effect}
                                        ruled={index > 0}
                                        expanded={
                                            effect.source === 'player' && effect.id === openId
                                        }
                                        onToggle={() =>
                                            setOpenId(effect.id === openId ? null : effect.id)
                                        }
                                        countDown={countDown(row)}
                                        failure={effectFailures(effect.id)}
                                    >
                                        {endChoices(row)}
                                        <DangerButton
                                            label={`Remove ${name}`}
                                            onPress={() => {
                                                leaveControl(key, [effect]);
                                                status.removeEffect(effect.id);
                                            }}
                                        />
                                    </EffectRow>
                                );
                            })}
                        </View>
                    )
                )}
                {concentration && (
                    <KeepsFocus onLost={() => leaveControl()} style={[styles.concentration, inset]}>
                        <Text style={styles.note}>
                            <Text style={styles.lead}>Concentrating on {concentration.name}.</Text>{' '}
                            {CONCENTRATION_ENDERS} would end it.
                        </Text>
                        <DangerButton
                            label="End concentration"
                            onPress={() => {
                                leaveControl();
                                status.endConcentration(concentration.effect_id);
                            }}
                        />
                        {effectFailures(concentration.effect_id)}
                    </KeepsFocus>
                )}
                <StepperRow
                    ref={exhaustionRef}
                    label="Exhaustion"
                    value={exhaustion}
                    min={0}
                    max={MAX_EXHAUSTION}
                    lowerLabel="Lower exhaustion"
                    raiseLabel="Raise exhaustion"
                    inset={isPhone}
                    suffix={`of ${MAX_EXHAUSTION}`}
                    onChange={status.setExhaustion}
                />
                {strips(failuresOf('status/exhaustion'))}
            </View>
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
