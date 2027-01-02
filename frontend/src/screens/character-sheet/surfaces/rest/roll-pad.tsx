import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type Ref } from 'react';
import {
    Platform,
    StyleSheet,
    Text,
    TextInput,
    View,
    type ViewInstance,
    type StyleProp,
    type TextStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useCanTypeAmount } from '@/components/amount-pad';
import { PrimaryButton } from '@/components/buttons';
import { InsetPressable } from '@/components/inset-pressable';
import { PrintPressable } from '@/components/print-pressable';
import { focusView } from '@/components/sheet-containers/focus';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { isRolled, type Rest } from '@/hooks/use-rest';
import { useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts, offsetShadow } from '@/theme';

import { pressedProps } from '../status/pressed-props';

import {
    describeRoll,
    enterFace,
    healingOf,
    ORDINALS,
    readRoll,
    type DicePool,
    type RollDraft,
} from './roll';
import { restStyles } from './styles';
import { useIsCramped } from './use-is-cramped';
import type { Roll } from './use-roll';

type RollPadProps = { rest: Rest; roll: Roll; draft: RollDraft; onFocusLost: () => void };

/**
 * Shows what some hit dice rolled, or takes what they showed at the table. Accepting it stages the roll
 * in Rest, which is what saves it.
 *
 * @param props.rest - The rest the dice are for.
 * @param props.roll - The open roll, kept in Rest.
 * @param props.draft - What it has so far.
 * @param props.onFocusLost - Gives focus to a control in Rest, when the roll goes with none of the buttons
 *   that open it left.
 */
export function RollPad({ rest, roll, draft, onFocusLost }: RollPadProps) {
    const { returnFocusTo, setDraft } = roll;
    const isPhone = useBreakpoint() === 'phone';
    const isCramped = useIsCramped();
    /** The first die or number key, which is always here. */
    const firstRef = useRef<ViewInstance>(null);
    const isAccepted = useRef(false);
    const leave = useEffectEvent(() => {
        const opener = returnFocusTo.current;
        // The button that accepts a roll goes with it, and a screen reader's focus goes too.
        if (opener && isAccepted.current) focusView(opener);
        // Closing gives focus to what opened the roll, which the sheet can have taken away as well.
        const isLost = Platform.OS === 'web' && document.activeElement === document.body;
        if (!opener && isLost) onFocusLost();
    });
    useEffect(() => () => leave(), []);

    const { spend, faces, active, source } = draft;
    const { count } = spend;
    const hasFaces = faces.length > 0;
    const reading = readRoll(draft);
    const staged = rest.spends
        .filter((one) => one !== spend && isRolled(one))
        .reduce((healing, one) => healing + healingOf(one, modifierOf(one, rest.dicePools)), 0);
    const { sum, result, lead, detail, action } = describeRoll(draft, reading, rest.sheet, staged);

    const accept = () => {
        if (!reading) return;
        isAccepted.current = true;
        rest.acceptRoll(spend, reading);
    };
    const passFocus = () => {
        // Crossing 720 replaces these controls. Otherwise the roll has gone.
        const view = firstRef.current ?? returnFocusTo.current;
        if (view) focusView(view);
        else onFocusLost();
    };

    return (
        <SheetSurface
            phone="sheet"
            title="Spend hit dice"
            subtitle={
                isPhone
                    ? `Spend ${count} hit ${count === 1 ? 'die' : 'dice'}${SOURCES[source ?? 'change']}`
                    : rest.sheet.name
            }
            returnFocusTo={returnFocusTo}
            onClose={roll.close}
        >
            <KeepsFocus onLost={passFocus} style={styles.roll}>
                <View style={styles.dice}>
                    {hasFaces ? (
                        faces.map((face, index) => (
                            <DieBox
                                key={index}
                                ref={index === 0 ? firstRef : undefined}
                                name={count === 1 ? 'Die' : `${ORDINALS[index]} die`}
                                die={draft.die}
                                face={face}
                                isActive={index === active}
                                onPress={() => setDraft({ ...draft, active: index })}
                            />
                        ))
                    ) : (
                        <TotalBox
                            draft={draft}
                            onChange={(total) => setDraft({ ...draft, total })}
                            onSubmit={accept}
                            onFocusLost={passFocus}
                        />
                    )}
                    <Bonus value={count * draft.modifier} />
                </View>
                <Text testID="roll-sum" aria-live="polite" style={styles.sum}>
                    {sum}
                    {result !== null && (
                        <>
                            {' = '}
                            <Text style={styles.result}>{minus(result)}</Text>
                        </>
                    )}
                </Text>
                {hasFaces && active !== null && (
                    <KeyGrid
                        label="What the die shows"
                        columns={4}
                        keys={Array.from({ length: draft.die }, (_, index) => ({
                            label: String(index + 1),
                            onPress: () => setDraft(enterFace(draft, index + 1)),
                        }))}
                    />
                )}
                {!hasFaces && (
                    <NumberPad
                        firstRef={firstRef}
                        text={draft.total}
                        onChange={(total) => setDraft({ ...draft, total })}
                    />
                )}
                <Text testID="roll-note" style={[restStyles.note, styles.note]}>
                    {lead !== '' && <Text style={styles.lead}>{lead} </Text>}
                    {detail}
                </Text>
                {hasFaces && active === null && (
                    <Text style={[restStyles.note, styles.note]}>
                        Tap {count === 1 ? 'the' : 'a'} die to change it.
                    </Text>
                )}
                <PrimaryButton
                    size={isCramped ? 'medium' : 'large'}
                    label={action}
                    disabled={!reading}
                    onPress={accept}
                    style={styles.accept}
                />
            </KeepsFocus>
        </SheetSurface>
    );
}

/** Where the dice were rolled, after `Spend 2 hit dice`. */
const SOURCES = { app: ', rolled in the app', table: ', rolled at the table', change: '' };

const modifierOf = ({ resource_id }: { resource_id: string }, pools: DicePool[]) =>
    pools.find((pool) => pool.resource_id === resource_id)?.modifier ?? 0;

/** Writes a number with a real minus sign. */
const minus = (value: number) => String(value).replace('-', '−');

type DieBoxProps = {
    ref?: Ref<ViewInstance>;
    /** Which die it is, such as `First die`. */
    name: string;
    die: number;
    face: number | null;
    isActive: boolean;
    onPress: () => void;
};

/** One die, which takes the next face while it's active. */
function DieBox({ ref, name, die, face, isActive, onPress }: DieBoxProps) {
    const scale = useTextScale(BOX_SCALE);
    const size = BOX_SIZE * scale;
    const ink = isActive && styles.activeInk;
    return (
        <PrintPressable
            ref={ref}
            role="button"
            // In the order they're drawn, so that voice control finds it by what it shows.
            aria-label={`${name}, ${face ?? 'not entered'}, d${die}`}
            {...pressedProps(isActive)}
            depth={3}
            onPress={onPress}
            style={[styles.box, { width: size, height: size }, isActive && styles.activeBox]}
        >
            <Text
                allowFontScaling={false}
                style={[
                    styles.number,
                    { fontSize: NUMBER_SIZE * scale },
                    face === null && styles.empty,
                    ink,
                ]}
            >
                {face ?? '?'}
            </Text>
            {/* The spaces keep it a word of its own in what the box says, and are even so it stays centered. */}
            <BoxLabel style={ink}>{` d${die} `}</BoxLabel>
        </PrintPressable>
    );
}

type TotalBoxProps = {
    draft: RollDraft;
    onChange: (total: string) => void;
    onSubmit: () => void;
    onFocusLost: () => void;
};

/** Five dice or more, added up. It's a field where there's room to type. */
function TotalBox({ draft, onChange, onSubmit, onFocusLost }: TotalBoxProps) {
    const canType = useCanTypeAmount();
    const [isFocused, setIsFocused] = useState(false);
    const scale = useTextScale(BOX_SCALE);
    const { spend, die, total } = draft;
    const dice = `${spend.count}d${die}`;
    const number = [styles.number, { fontSize: NUMBER_SIZE * scale }];

    return (
        <View
            style={[
                styles.box,
                styles.shadow,
                { width: TOTAL_WIDTH * scale, height: BOX_SIZE * scale },
            ]}
        >
            {canType ? (
                <KeepsFocus
                    onLost={onFocusLost}
                    // Android brings back its own padding when an input's shadow changes, so this draws it.
                    style={[styles.field, isFocused && styles.fieldFocused]}
                >
                    <TextInput
                        aria-label={`Total of ${dice}`}
                        value={total}
                        onChangeText={onChange}
                        onSubmitEditing={onSubmit}
                        // Escape only closes a side panel while focus is in it.
                        blurOnSubmit={Platform.OS !== 'web'}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setIsFocused(false)}
                        inputMode="numeric"
                        maxLength={MAX_DIGITS}
                        placeholder="?"
                        placeholderTextColor={colors.dim}
                        allowFontScaling={false}
                        style={[number, styles.input]}
                    />
                </KeepsFocus>
            ) : (
                <Text allowFontScaling={false} style={[number, total === '' && styles.empty]}>
                    {total || '?'}
                </Text>
            )}
            <BoxLabel>{`${dice} total`}</BoxLabel>
        </View>
    );
}

/** The dim line under a box's number. */
function BoxLabel({ style, children }: { style?: StyleProp<TextStyle>; children: string }) {
    const fontSize = 10 * useTextScale(1.5);
    return (
        <Text allowFontScaling={false} style={[styles.boxLabel, { fontSize }, style]}>
            {children}
        </Text>
    );
}

/** What's added to the dice, beside them. */
function Bonus({ value }: { value: number }) {
    const fontSize = 24 * useTextScale(BOX_SCALE);
    if (value === 0) return null;
    return (
        <Text aria-hidden allowFontScaling={false} style={[styles.bonus, { fontSize }]}>
            {value > 0 ? `+${value}` : minus(value)}
        </Text>
    );
}

type NumberPadProps = {
    firstRef: Ref<ViewInstance>;
    text: string;
    onChange: (text: string) => void;
};

/** Enters a number without opening a keyboard. */
function NumberPad({ firstRef, text, onChange }: NumberPadProps) {
    const digit = (label: string) => ({
        label,
        onPress: () => onChange((text + label).slice(0, MAX_DIGITS)),
    });
    return (
        <KeyGrid
            label="Total on the dice"
            columns={3}
            firstRef={firstRef}
            keys={[
                ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
                { label: 'Clear', onPress: () => onChange('') },
                digit('0'),
                {
                    label: 'Delete the last digit',
                    icon: <DeleteIcon />,
                    onPress: () => onChange(text.slice(0, -1)),
                },
            ]}
        />
    );
}

type KeyGridProps = {
    label: string;
    columns: number;
    firstRef?: Ref<ViewInstance>;
    keys: { label: string; icon?: ReactNode; onPress: () => void }[];
};

/** Rows of equal buttons. A last row that isn't full leaves a gap at its end. */
function KeyGrid({ label, columns, firstRef, keys }: KeyGridProps) {
    const rows = Array.from({ length: Math.ceil(keys.length / columns) }, (_, row) =>
        Array.from({ length: columns }, (_cell, column) => keys[row * columns + column]),
    );
    return (
        <View role="group" aria-label={label} style={styles.grid}>
            {rows.map((row, index) => (
                <View key={index} style={styles.gridRow}>
                    {row.map((key, column) =>
                        key ? (
                            <InsetPressable
                                key={key.label}
                                ref={index + column === 0 ? firstRef : undefined}
                                aria-label={key.icon ? key.label : undefined}
                                onPress={key.onPress}
                                style={[styles.cell, styles.key]}
                            >
                                {key.icon ?? <Text style={styles.keyText}>{key.label}</Text>}
                            </InsetPressable>
                        ) : (
                            <View key={column} style={styles.cell} />
                        ),
                    )}
                </View>
            ))}
        </View>
    );
}

function DeleteIcon() {
    return (
        <Svg
            aria-hidden
            width={18}
            height={18}
            viewBox="0 0 16 16"
            fill="none"
            stroke={colors.structural}
            strokeWidth={1.8}
        >
            <Path d="M6 3.5h8v9H6L2 8zM8.5 6.2l3.4 3.6M11.9 6.2 8.5 9.8" />
        </Svg>
    );
}

/** A die's sides, and a total's width, at normal text size, in points. */
const BOX_SIZE = 72;
const TOTAL_WIDTH = 120;
const NUMBER_SIZE = 30;
/** The most a box grows with the text, so that three dice still fit across a phone. */
const BOX_SCALE = 1.25;
/** Enough for any total that some hit dice can make. */
const MAX_DIGITS = 3;

const styles = StyleSheet.create({
    roll: { paddingHorizontal: 8 },
    dice: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        minHeight: 84,
        marginTop: 8,
        marginBottom: 2,
    },
    box: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    shadow: { boxShadow: offsetShadow(3, 'accent') },
    activeBox: { backgroundColor: colors.structural },
    activeInk: { color: colors.onStructural },
    number: {
        alignSelf: 'stretch',
        fontFamily: fonts.bold,
        textAlign: 'center',
        color: colors.structural,
    },
    empty: { color: colors.dim },
    boxLabel: { fontFamily: fonts.bold, color: colors.dim },
    field: {
        width: '90%',
        flexShrink: 1,
        justifyContent: 'center',
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    fieldFocused: { boxShadow: `inset 0 0 0 2px ${colors.structural}` },
    // The box shows focus.
    input: { width: '100%', minHeight: 44, padding: 0, outlineStyle: 'solid', outlineWidth: 0 },
    bonus: { fontFamily: fonts.bold, color: colors.structural },
    sum: {
        marginTop: 10,
        fontFamily: fonts.semiBold,
        fontSize: 13.5,
        textAlign: 'center',
        color: colors.dim,
    },
    result: { fontFamily: fonts.bold, fontSize: 16, color: colors.structural },
    grid: { gap: 6, marginTop: 10 },
    gridRow: { flexDirection: 'row', gap: 6 },
    cell: { flex: 1 },
    key: {
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 1.5,
        borderColor: colors.structural,
    },
    keyText: { fontFamily: fonts.bold, fontSize: 15, color: colors.structural },
    note: { marginTop: 10 },
    lead: { fontFamily: fonts.bold },
    accept: { marginTop: 12 },
});
