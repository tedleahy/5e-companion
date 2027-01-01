import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { HitPointsWrite } from '@/api/character-sheet-writes';
import { firstName } from '@/characters/display';
import { AmountPad, readAmount } from '@/components/amount-pad';
import { focusView } from '@/components/sheet-containers/focus';
import { PadSwitch } from '@/components/sheet-containers/pad-switch';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useCharacterWriter } from '@/hooks/use-character-writer';
import { colors, offsetShadow } from '@/theme';

import { FailureStrip, useHitPointFailure } from './hit-points-failure';
import { previewChange, type HitPointKind } from './hit-points-preview';
import { ConcentrationReminder, type SaveDue } from './hit-points-reminder';

import type { SurfaceProps } from '.';

const KINDS = [
    { key: 'damage', label: 'Damage' },
    { key: 'heal', label: 'Heal' },
    { key: 'set_temporary', label: 'Temporary' },
] as const;
const FIELD_LABELS = {
    damage: 'Damage amount',
    heal: 'Healing amount',
    set_temporary: 'Temporary amount',
};
const QUICK_AMOUNTS = [1, 2, 5, 10];

/** Damage that took the character to 0, the automatic Unconscious it added, and the spell that ended. */
type Drop = { unconsciousId: string; endedSpell?: string };

/**
 * Applies damage, healing and temporary hit points. It stays open on what Rails saved. Damage to a
 * concentrating character turns it into a reminder of the save to roll.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 * @param props.onClose - Closes the pad.
 */
export function HitPointPad({ sheet, onClose }: SurfaceProps) {
    const [{ saving, failures }, writer] = useCharacterWriter(sheet.id);
    const failure = useHitPointFailure(sheet);
    // A change that failed after the pad had closed is there to try again.
    const [failed] = useState(() => failures.hit_points?.body as HitPointsWrite | undefined);
    const [kind, setKind] = useState<HitPointKind>(failed?.kind ?? 'damage');
    const [texts, setTexts] = useState<Partial<Record<HitPointKind, string>>>(
        failed ? { [failed.kind]: String(failed.amount || '') } : {},
    );
    const [drop, setDrop] = useState<Drop | null>(null);
    const [save, setSave] = useState<SaveDue | null>(null);
    const isPhone = useBreakpoint() === 'phone';
    const amountRef = useRef<ViewInstance>(null);
    const keepRef = useRef<ViewInstance>(null);

    // Healing ends that Unconscious, and another drop adds a new one. Either can happen on another device.
    const shownDrop = drop && drop.unconsciousId === automaticUnconscious(sheet) ? drop : null;
    // Not for a spell that has ended since, here or anywhere else.
    const due = save && sheet.concentration?.effect_id === save.effect_id ? save : null;
    const text = texts[kind] ?? '';
    const preview = previewChange(kind, text, sheet, shownDrop?.endedSpell);
    const isSaving = saving.hit_points !== undefined;

    // The player has seen it by now. One that comes later shows on the sheet.
    useEffect(() => () => writer.dismissFailure('hit_points'), [writer]);

    // Each replaces the control that had focus.
    const wasDue = useRef(false);
    const isDue = due !== null;
    useEffect(() => {
        if (isDue !== wasDue.current) focusView((isDue ? keepRef : amountRef).current);
        wasDue.current = isDue;
    }, [isDue]);

    const apply = async () => {
        const { lock_version, hit_points, concentration } = sheet;
        const amount = readAmount(text)!;
        const saved = await writer.submit('hit_points', { lock_version, kind, amount });
        if (!saved) return;

        // Without an amount, the button for temporary hit points would clear the ones just set.
        if (kind === 'set_temporary') return;
        // Unless the player has changed it since.
        setTexts((now) => (now[kind] === text ? { ...now, [kind]: '' } : now));
        if (kind === 'heal') return;

        if (saved.concentration) setSave({ ...saved.concentration, damage: amount });
        if (saved.hit_points.current === 0 && hit_points.current !== 0) {
            const unconsciousId = automaticUnconscious(saved);
            const endedSpell = saved.concentration ? undefined : concentration?.name;
            setDrop(unconsciousId ? { unconsciousId, endedSpell } : null);
            setKind('heal');
        }
    };

    const dismissFailure = () => {
        const lost = failures.hit_points!.lost as HitPointsWrite[];
        writer.dismissFailure('hit_points');
        // Another amount was never sent, so it's still to be applied.
        setTexts((now) => {
            const next = { ...now };
            for (const change of lost) {
                if (readAmount(next[change.kind] ?? '') === change.amount) next[change.kind] = '';
            }
            return next;
        });
        focusView(amountRef.current);
    };

    const card = [isPhone ? styles.bare : styles.card, !isPhone && due && styles.concentration];

    return (
        <SheetSurface
            phone="sheet"
            title={due ? 'Concentration save' : 'Hit points'}
            subtitle={sheet.name}
            onClose={onClose}
        >
            {shownDrop && !due && (
                <DropStrip
                    name={firstName(sheet.name)}
                    isPhone={isPhone}
                    endedSpell={shownDrop.endedSpell}
                />
            )}
            <View style={card}>
                {due ? (
                    <ConcentrationReminder
                        sheet={sheet}
                        save={due}
                        keepRef={keepRef}
                        onKeep={() => setSave(null)}
                    />
                ) : (
                    <>
                        <View style={styles.tabs}>
                            <PadSwitch
                                role="tablist"
                                label="Hit point pad"
                                options={KINDS}
                                value={kind}
                                onChange={setKind}
                                optionWidth={66}
                            />
                        </View>
                        <AmountPad
                            ref={amountRef}
                            label={FIELD_LABELS[kind]}
                            text={text}
                            onChangeText={(next) => setTexts((now) => ({ ...now, [kind]: next }))}
                            quickAmounts={QUICK_AMOUNTS}
                            note={preview.note}
                            problem={preview.problem}
                            action={
                                isSaving
                                    ? 'Saving'
                                    : failure?.mayBeIncluded
                                      ? 'Dismiss the warning first'
                                      : preview.action
                            }
                            onApply={
                                preview.canApply && !isSaving && !failure?.mayBeIncluded
                                    ? () => void apply()
                                    : null
                            }
                        >
                            {failure && (
                                <View style={styles.failure}>
                                    <FailureStrip
                                        inBlock
                                        lead={failure.lead}
                                        detail={failure.detail}
                                        {...(failure.mayBeIncluded && {
                                            action: 'Dismiss',
                                            onAction: dismissFailure,
                                        })}
                                    />
                                </View>
                            )}
                        </AmountPad>
                    </>
                )}
            </View>
        </SheetSurface>
    );
}

/** The id of the Unconscious that dropping to 0 added, while it lasts. */
function automaticUnconscious({ conditions }: CharacterSheet): string | undefined {
    return conditions
        .flatMap(({ effects }) => effects)
        .find(({ source }) => source === 'zero_hit_points')?.id;
}

type DropStripProps = { name: string; isPhone: boolean; endedSpell?: string };

/** Says that the character is at 0, and what that caused. */
function DropStrip({ name, isPhone, endedSpell }: DropStripProps) {
    const lead = `${name} is at 0 hit points.`;
    const ended = endedSpell ? `, and concentration on ${endedSpell} ended` : '';
    const detail = `Unconscious was added${ended}.`;
    useAnnouncement(`${lead} ${detail}`);

    return (
        <View role="status" style={isPhone && styles.phoneDrop}>
            <WarningStrip lead={lead} detail={detail} inBlock={isPhone} />
        </View>
    );
}

const styles = StyleSheet.create({
    // A bottom sheet is already a card.
    bare: { paddingTop: 6, paddingHorizontal: 8 },
    card: {
        padding: 12,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    concentration: { borderColor: colors.overprint },
    tabs: { marginBottom: 11 },
    phoneDrop: { marginTop: 6, marginBottom: 5, marginHorizontal: 8 },
    failure: { marginTop: 10 },
});
