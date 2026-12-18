import { StyleSheet, Text, View } from 'react-native';

import type { Attack } from '@/api/character-sheet';
import { attackLine, formatSigned } from '@/characters/display';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, fonts, typography } from '@/theme';

import { RowText } from './row-text';

/**
 * The attacks with their hit and damage in columns. Screen readers get a table on the web and one
 * element per row on native, so a number is never read without its attack.
 *
 * @param props.attacks - The attacks to show, in the API's order.
 */
export function AttackTable({ attacks }: { attacks: Attack[] }) {
    const stacked = useStackedRows();

    return (
        <View role="table" aria-label="Attacks">
            {/* Stacked rows have no columns to head. */}
            {!stacked && (
                <View role="row" accessible style={[styles.row, styles.header]}>
                    <Text role="columnheader" style={[styles.headerText, styles.nameColumn]}>
                        Attack
                    </Text>
                    <Text role="columnheader" style={[styles.headerText, styles.hitColumn]}>
                        Hit
                    </Text>
                    <Text role="columnheader" style={[styles.headerText, styles.damageColumn]}>
                        Damage
                    </Text>
                </View>
            )}
            {attacks.map((attack) => (
                <AttackRow key={attack.id} attack={attack} stacked={stacked} />
            ))}
        </View>
    );
}

function AttackRow({ attack, stacked }: { attack: Attack; stacked: boolean }) {
    const { name, save, damage } = attack;
    const hit = save ? (save.dc?.toString() ?? null) : formatSigned(attack.attack_bonus);
    const saveLabel = save && `${save.ability[0].toUpperCase()}${save.ability.slice(1)} save`;

    return (
        <View
            role="row"
            accessible
            style={[styles.row, styles.attack, stacked && styles.attackStacked]}
        >
            <View role="cell" style={stacked ? styles.fullWidth : styles.nameColumn}>
                <RowText name={name} summary={attackLine(attack)} stacked />
            </View>
            <View
                role="cell"
                aria-label={hit === null ? `${saveLabel ?? 'Hit'} not set` : undefined}
                style={!stacked && styles.hitColumn}
            >
                <Text style={[styles.hit, !stacked && styles.centered, hit === null && styles.dim]}>
                    {hit ?? '–'}
                </Text>
                {saveLabel && (
                    <Text style={[styles.save, !stacked && styles.centered]}>{saveLabel}</Text>
                )}
            </View>
            <View role="cell" style={!stacked && styles.damageColumn}>
                {damage.map(({ dice, type }, index) => (
                    <View key={index}>
                        <Text style={[styles.dice, !stacked && styles.right]}>{dice}</Text>
                        <Text style={[styles.damageType, !stacked && styles.right]}>{type}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    header: {
        paddingBottom: 6,
    },
    headerText: {
        ...typography.groupLabel,
        color: colors.dim,
    },
    attack: {
        paddingVertical: 8,
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    attackStacked: {
        flexWrap: 'wrap',
        alignItems: 'flex-start',
        columnGap: 20,
    },
    nameColumn: {
        flex: 1,
    },
    fullWidth: {
        width: '100%',
    },
    // Both number columns are wide enough for their longest word, "Dex save" and "bludgeoning", up
    // to the text size where rows stack.
    hitColumn: {
        width: 44,
        textAlign: 'center',
    },
    damageColumn: {
        width: 104,
        textAlign: 'right',
    },
    centered: {
        textAlign: 'center',
    },
    right: {
        textAlign: 'right',
    },
    hit: {
        fontFamily: fonts.bold,
        fontSize: 15,
        color: colors.structural,
    },
    dim: {
        color: colors.dim,
    },
    save: {
        marginTop: 1,
        fontFamily: fonts.semiBold,
        fontSize: 10,
        color: colors.dim,
    },
    dice: {
        fontFamily: fonts.semiBold,
        fontSize: 12.5,
        color: colors.text,
    },
    damageType: {
        marginTop: 1,
        fontFamily: fonts.medium,
        fontSize: 10.5,
        color: colors.dim,
    },
});
