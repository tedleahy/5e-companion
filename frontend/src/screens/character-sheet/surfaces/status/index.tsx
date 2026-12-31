import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import type { ConditionEffect, EndChoice, StandardConditionKey } from '@/api/character-sheet';
import { SecondaryButton } from '@/components/buttons';
import { FocusKeeper } from '@/components/focus-keeper';
import { GroupLabel } from '@/components/sheet-blocks/block';
import { focusView } from '@/components/sheet-containers/focus';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { colors, fonts } from '@/theme';

import type { SurfaceProps } from '..';

import { ConditionGrid } from './condition-grid';
import { DangerButton } from './danger-button';
import { EffectRow } from './effect-row';
import { EndChoices } from './end-choices';
import { InspirationRow } from './inspiration-row';
import { CONCENTRATION_ENDERS, STANDARD_CONDITIONS } from './standard-conditions';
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
    const lowerRef = useRef<ViewInstance | null>(null);
    const raiseRef = useRef<ViewInstance | null>(null);

    /** Moves focus off a control that's about to go, to its condition's button or else to exhaustion. */
    const leaveControl = (conditionKey?: string) => {
        const stepper = exhaustion < MAX_EXHAUSTION ? raiseRef : lowerRef;
        focusView((conditionKey && toggles.current[conditionKey]) || stepper.current);
    };

    const toggle = async (key: StandardConditionKey) => {
        const effects = conditions.find((condition) => condition.key === key)?.effects;
        if (!effects) {
            const added = await status.addCondition(key);
            if (added) setOpenId(added);
            return;
        }
        effects
            .filter(({ source }) => source === 'player')
            .forEach(({ id }) => status.removeEffect(id));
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

    const endChoices = (name: string, { id, ends }: ConditionEffect, isInset = false) => (
        <EndChoices
            name={name}
            // Only something other than the player's own ends automatically.
            ends={ends as EndChoice}
            inset={isInset}
            onChange={(next) => status.setEnd(id, next)}
        />
    );
    const countDown = (key: string, name: string, { id, source, ends }: ConditionEffect) =>
        source === 'player' &&
        ends.kind === 'rounds' && (
            <SecondaryButton
                size="medium"
                label="Count down"
                aria-label={`Count down ${name}`}
                onPress={() => {
                    if (ends.rounds === 1) leaveControl(key);
                    status.countDown(id, ends.rounds);
                }}
            />
        );
    const inset = isPhone && styles.inset;

    return (
        <SheetSurface phone="sheet" title="Status" subtitle={sheet.name} onClose={onClose}>
            <FocusKeeper within={bodyRef} onFocusRemoved={() => leaveControl()}>
                <View ref={bodyRef} style={[styles.body, isPhone && styles.phoneBody]}>
                    <View style={inset}>
                        <InspirationRow
                            checked={status.inspiration}
                            onChange={status.setInspiration}
                        />
                    </View>
                    <ConditionGrid
                        conditions={conditions}
                        isAdding={status.isAdding}
                        onToggle={(key) => void toggle(key)}
                        buttonRef={(key, view) => {
                            toggles.current[key] = view;
                        }}
                    />
                    {single ? (
                        <View style={styles.single}>
                            {endChoices(single.name, single.effect, isPhone)}
                            <View style={inset}>
                                {countDown(single.key, single.name, single.effect)}
                            </View>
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
                                    >
                                        {endChoices(name, effect)}
                                        <DangerButton
                                            label={`Remove ${name}`}
                                            onPress={() => {
                                                leaveControl(key);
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
