import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ReactNode } from 'react';

import type { LongRestPreview, RestChange, RestUnchanged } from '@/api/character-sheet-writes';
import { sameApartFromVersion } from '@/api/characters';
import { Mark } from '@/components/marks';
import { Block, GroupLabel } from '@/components/sheet-blocks/block';
import type { Rest } from '@/hooks/use-rest';
import { colors, fonts, typography } from '@/theme';

import { startOfRow } from './sheet-changes';
import { StepPair } from './step-pair';
import { restStyles } from './styles';

/**
 * Lists everything a rest would change, then what it would end, then what stays as it is, in the order
 * Rails gives. On a long rest with more hit dice spent than come back, the player splits them here.
 *
 * @param props.rest - The rest being planned.
 * @param props.onFocusLost - Moves focus on when neither button of a split can take it.
 */
export function WhatChanges({ rest, onFocusLost }: { rest: Rest; onFocusLost: () => void }) {
    const { preview } = rest;
    if (!preview) return null;

    const isLong = preview.length === 'long';
    const { changes, ends, unchanged } = preview;
    const recovery = isLong && preview.recovery.adjustable ? preview.recovery : null;

    return (
        <Block title="What changes" note={isLong ? '8 hours' : undefined} headingLevel={3}>
            {changes.length + ends.length === 0 && (
                <Text style={restStyles.note}>Nothing changes.</Text>
            )}
            {changes.map((change, index) => {
                const pool = recovery?.pools.find((one) => one.resource_id === change.resource_id);
                // A die that the player moves shows at once, before Rails answers.
                const recovered = pool && rest.recovered[pool.resource_id];
                const after =
                    recovered !== pool?.recovered ? change.before + recovered! : change.after;
                const value = (
                    <Value>
                        <Text style={styles.was}>{change.before}</Text> → {after}
                    </Value>
                );
                return (
                    <Row key={rowKey(change)} {...change} first={index === 0}>
                        <WasMark row={change} rest={rest} />
                        {pool ? (
                            <SplitSteps
                                rest={rest}
                                pools={recovery!.pools}
                                pool={pool}
                                onFocusLost={onFocusLost}
                            >
                                {value}
                            </SplitSteps>
                        ) : (
                            value
                        )}
                    </Row>
                );
            })}
            {ends.map((effect, index) => (
                <Row key={effect.effect_id} {...effect} first={changes.length + index === 0}>
                    <Mark tone="conc" label="Ends" />
                </Row>
            ))}
            {recovery && (
                <Text style={[restStyles.note, styles.splitNote]}>
                    {`${recovery.total} hit dice come back in all. Taking one from a pool gives it to ${
                        recovery.pools.length === 2 ? 'the other' : 'another'
                    }.`}
                </Text>
            )}
            {unchanged.length > 0 && (
                <GroupLabel>{isLong ? 'Not on this rest' : 'Not on a short rest'}</GroupLabel>
            )}
            {unchanged.map((row) => (
                <Row key={row.effect_id ?? rowKey(row)} {...row}>
                    <WasMark row={row} rest={rest} />
                    {row.current === null ? (
                        <Mark tone="conc" label="Active" />
                    ) : (
                        <Value>
                            {row.current}
                            {row.maximum !== null && ` of ${row.maximum}`}
                        </Value>
                    )}
                </Row>
            ))}
        </Block>
    );
}

/** What tells a row from the others, which it keeps from one preview to the next. */
function rowKey({ kind, resource_id }: Pick<RestChange, 'resource_id'> & { kind: string }) {
    return `${kind}/${resource_id}`;
}

type WasMarkProps = { row: RestChange | RestUnchanged; rest: Rest };

/** What a row said before the sheet changed, if that was different. */
function WasMark({ row, rest: { seen, body, isCurrent } }: WasMarkProps) {
    if (!isCurrent || !seen) return null;

    const start = 'before' in row ? row.before : row.current;
    const oldStart = startOfRow(row, seen.sheet) ?? start;
    const old = seen.outcome?.preview.changes.find((one) => rowKey(one) === rowKey(row));
    // What a rest with other choices would have brought it to says nothing about the sheet.
    const wasSameRest = old && sameApartFromVersion(seen.outcome!.body, body);
    if ('after' in row && wasSameRest && (oldStart !== start || old.after !== row.after)) {
        return <Mark tone="bad" label={`Was ${oldStart} → ${old.after}`} />;
    }
    return oldStart === start ? null : <Mark tone="bad" label={`Was ${oldStart}`} />;
}

type SplitStepsProps = {
    rest: Rest;
    pools: LongRestPreview['recovery']['pools'];
    pool: LongRestPreview['recovery']['pools'][number];
    onFocusLost: () => void;
    children: ReactNode;
};

/** The stepper of one pool's recovered dice. A die only ever moves, so the total stays right. */
function SplitSteps({ rest, pools, pool, onFocusLost, children }: SplitStepsProps) {
    const { recovered, moveDie } = rest;
    const id = pool.resource_id;
    const others = pools.filter((one) => one !== pool);
    const taker = others.find((one) => recovered[one.resource_id] < one.missing);
    const giver = others.find((one) => recovered[one.resource_id] > 0);

    return (
        <StepPair
            size="small"
            lowerLabel={`Recover one less of ${pool.name}`}
            raiseLabel={`Recover one more of ${pool.name}`}
            onLower={recovered[id] > 0 && taker ? () => moveDie(id, taker.resource_id) : null}
            onRaise={
                recovered[id] < pool.missing && giver ? () => moveDie(giver.resource_id, id) : null
            }
            onFocusLost={onFocusLost}
        >
            {children}
        </StepPair>
    );
}

type RowProps = { name: string; detail: string; first?: boolean; children: ReactNode };

/** One row: a name over its detail, and a value, marks or a stepper at the right. */
function Row({ name, detail, first = false, children }: RowProps) {
    const { fontScale } = useWindowDimensions();
    return (
        <View testID="rest-row" style={[styles.row, first ? styles.firstRow : styles.ruled]}>
            <View style={[styles.text, { flexBasis: TEXT_WIDTH * fontScale }]}>
                <Text style={[typography.rowName, styles.name]}>{name}</Text>
                <Text style={[typography.rowSummary, styles.detail]}>{detail}</Text>
            </View>
            <View style={styles.end}>{children}</View>
        </View>
    );
}

function Value({ children }: { children: ReactNode }) {
    return <Text style={styles.value}>{children}</Text>;
}

/** The least room a row's text gets beside its value, at normal text size, in points. */
const TEXT_WIDTH = 120;

const styles = StyleSheet.create({
    // Enlarged text drops the value under the text.
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 10,
        rowGap: 6,
        paddingVertical: 9,
    },
    firstRow: { paddingTop: 0 },
    ruled: { borderTopWidth: 1.5, borderTopColor: colors.rule },
    // It can't shrink, because Android then ignores its basis and squeezes the text instead.
    text: { flexGrow: 1, flexShrink: 0, maxWidth: '100%' },
    name: { color: colors.text },
    detail: { marginTop: 1, color: colors.dim },
    end: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 10,
        marginLeft: 'auto',
    },
    value: { fontFamily: fonts.bold, fontSize: 14, color: colors.structural },
    was: { fontFamily: fonts.medium, color: colors.dim },
    splitNote: { marginTop: 4 },
});
