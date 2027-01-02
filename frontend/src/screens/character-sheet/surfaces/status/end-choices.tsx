import { StyleSheet, Text, View } from 'react-native';

import type { EndChoice } from '@/api/character-sheet';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { PadSwitch } from '@/components/sheet-containers/pad-switch';
import { colors, typography } from '@/theme';

import { StepperRow } from './stepper-row';

const CHOICES = [
    { key: 'by_hand', label: 'By hand' },
    { key: 'rounds', label: 'Rounds' },
    { key: 'any_rest', label: 'Any rest' },
    { key: 'long_rest', label: 'Long rest' },
] as const satisfies { key: EndChoice['kind']; label: string }[];

type EndChoicesProps = {
    name?: string;
    ends: EndChoice;
    inset?: boolean;
    disabled?: boolean;
    onChange: (ends: EndChoice) => void;
    onFocusLost?: () => void;
};

/**
 * Chooses when a condition ends, and after how many rounds when it's that. Rounds start at 1.
 *
 * @param props.name - The condition's name. Leave it out for one that isn't added yet, under a heading.
 * @param props.ends - The choice now.
 * @param props.inset - Whether to set the text in from the edges of the choices, as a phone's rows are.
 *   Defaults to false.
 * @param props.disabled - Whether the choice can't be changed for now. Defaults to false.
 * @param props.onChange - Called with a different choice, or a different number of rounds.
 * @param props.onFocusLost - Gives focus to something else when a refresh takes the stepper. Leave it out
 *   where no refresh can.
 */
export function EndChoices({
    name,
    ends,
    inset = false,
    disabled = false,
    onChange,
    onFocusLost = () => {},
}: EndChoicesProps) {
    const choose = (kind: EndChoice['kind']) => {
        if (kind === ends.kind) return;
        onChange(kind === 'rounds' ? { kind, rounds: 1 } : { kind, rounds: null });
    };

    return (
        <View>
            {name !== undefined && (
                <Text
                    aria-hidden
                    style={[typography.groupLabel, styles.label, inset && styles.inset]}
                >
                    {name} ends
                </Text>
            )}
            <PadSwitch
                role="radiogroup"
                outlined
                label={`When ${name ?? 'the condition'} ends`}
                options={CHOICES}
                value={ends.kind}
                onChange={choose}
                disabled={disabled}
                optionWidth={62}
            />
            {ends.kind === 'rounds' && (
                <KeepsFocus onLost={onFocusLost} style={styles.rounds}>
                    <StepperRow
                        label={name === undefined ? 'Rounds' : 'Rounds left'}
                        value={ends.rounds}
                        min={disabled ? ends.rounds : 1}
                        max={disabled ? ends.rounds : Infinity}
                        inset={inset}
                        lowerLabel="One round less"
                        raiseLabel="One round more"
                        onChange={(rounds) => onChange({ kind: 'rounds', rounds })}
                    />
                </KeepsFocus>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    label: { marginBottom: 6, color: colors.dim },
    inset: { paddingHorizontal: 8 },
    rounds: { marginTop: 10 },
});
