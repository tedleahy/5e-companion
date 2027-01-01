import type { Ref } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import type { CharacterSheet, Concentration } from '@/api/character-sheet';
import { firstName, formatSigned } from '@/characters/display';
import { DangerButton, SecondaryButton } from '@/components/buttons';
import { Heading } from '@/components/heading';
import { useAnnouncement } from '@/hooks/use-announcement';
import { useCharacterWriter } from '@/hooks/use-character-writer';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts, offsetShadow, typography } from '@/theme';

import { FailureStrip, failureReason } from './hit-points-failure';

/** The spell a concentration save is for, and the damage that made it due. */
export type SaveDue = Concentration & { damage: number };

type ConcentrationReminderProps = {
    sheet: CharacterSheet;
    save: SaveDue;
    keepRef: Ref<ViewInstance>;
    onKeep: () => void;
};

/** The longest name that fits beside "Keep" on the narrowest phone at double the text size. */
const MAX_NAME_LENGTH = 12;

/**
 * Reminds the player to roll a concentration save at the table, and can end the spell. It records
 * nothing about the roll.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 * @param props.save - What the save is for.
 * @param props.keepRef - Set to the button that keeps the spell.
 * @param props.onKeep - Puts the reminder away. Take it away too once the sheet has lost the spell.
 */
export function ConcentrationReminder({
    sheet,
    save,
    keepRef,
    onKeep,
}: ConcentrationReminderProps) {
    const { effect_id, name: spell, damage } = save;
    const [{ saving, failures }, writer] = useCharacterWriter(sheet.id);
    const target = `status/effects/${effect_id}` as const;
    const failure = failures[target];
    const textScale = useTextScale(1.4);
    // Halves, as drawn, until enlarged labels need a row each.
    const action = [styles.action, textScale > 1 && styles.enlargedAction];

    const half = Math.floor(damage / 2);
    const dc = Math.max(half, 10);
    const halfIs = damage % 2 === 0 ? ` is ${half}` : `, rounded down, is ${half}`;
    const bonus = formatSigned(
        sheet.saving_throws.find(({ ability }) => ability === 'con')!.bonus.value,
    );
    const reason = `${firstName(sheet.name)} took ${damage} damage, and half of it${
        half < 10 ? ' is under 10' : halfIs
    }.${bonus === null ? '' : ` The Constitution save is ${bonus}.`}`;
    useAnnouncement(`Concentration save for ${spell}. DC ${dc}. ${reason}`);

    const end = () =>
        void writer.submit('status', {
            lock_version: sheet.lock_version,
            kind: 'end_concentration',
            effect_id,
        });

    return (
        <>
            <View style={styles.top}>
                <Heading level={3} style={styles.title}>
                    Concentration save
                </Heading>
                <Text style={styles.spell}>{spell}</Text>
            </View>
            <View style={styles.value}>
                <View aria-hidden style={styles.number}>
                    <Text
                        allowFontScaling={false}
                        style={[styles.dc, { fontSize: 26 * textScale }]}
                    >
                        {dc}
                    </Text>
                </View>
                <Text style={styles.reason}>
                    <Text style={styles.reasonLead}>DC {dc}.</Text> {reason}
                </Text>
            </View>
            <Text style={styles.note}>Roll at the table. A failed save ends {spell}.</Text>
            {failure && (
                <View style={styles.failure}>
                    <FailureStrip
                        inBlock
                        lead={
                            failure.reason === 'refused'
                                ? `${spell} didn't end.`
                                : `${spell} may not have ended.`
                        }
                        detail={failureReason(failure)}
                    />
                </View>
            )}
            <View style={styles.actions}>
                <SecondaryButton
                    ref={keepRef}
                    size="medium"
                    label={spell.length > MAX_NAME_LENGTH ? 'Keep concentrating' : `Keep ${spell}`}
                    onPress={onKeep}
                    style={action}
                />
                <DangerButton
                    size="small"
                    label={saving[target] ? 'Ending' : 'End concentration'}
                    onPress={end}
                    style={action}
                />
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
    title: { ...typography.rowName, color: colors.overprint },
    spell: { ...typography.rowSummary, marginLeft: 'auto', color: colors.dim },
    value: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 10 },
    number: {
        width: 72,
        height: 72,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(3, 'accent'),
    },
    dc: { fontFamily: fonts.bold, color: colors.structural },
    reason: { flex: 1, ...typography.status, lineHeight: 19, color: colors.dim },
    reasonLead: { fontFamily: fonts.bold, color: colors.text },
    note: {
        marginTop: 10,
        fontFamily: fonts.medium,
        fontSize: 11.5,
        lineHeight: 16.5,
        color: colors.dim,
    },
    failure: { marginTop: 10 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
    action: { flexGrow: 1, flexBasis: '40%' },
    enlargedAction: { flexBasis: '100%' },
});
