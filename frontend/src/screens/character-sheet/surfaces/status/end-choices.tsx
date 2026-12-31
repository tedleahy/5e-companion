import { StyleSheet, Text, View } from 'react-native';

import type { EndChoice } from '@/api/character-sheet';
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
    name: string;
    ends: EndChoice;
    onChange: (ends: EndChoice) => void;
};

/**
 * Chooses when a condition ends, and after how many rounds when it's that. Rounds start at 1.
 *
 * @param props.name - The condition's name.
 * @param props.ends - The choice now.
 * @param props.onChange - Called with a different choice, or a different number of rounds.
 */
export function EndChoices({ name, ends, onChange }: EndChoicesProps) {
    const choose = (kind: EndChoice['kind']) => {
        if (kind === ends.kind) return;
        onChange(kind === 'rounds' ? { kind, rounds: 1 } : { kind, rounds: null });
    };

    return (
        <View>
            <Text aria-hidden style={[typography.groupLabel, styles.label]}>
                {name} ends
            </Text>
            <PadSwitch
                role="radiogroup"
                label={`When ${name} ends`}
                options={CHOICES}
                value={ends.kind}
                onChange={choose}
                optionWidth={62}
            />
            {ends.kind === 'rounds' && (
                <View style={styles.rounds}>
                    <StepperRow
                        label="Rounds left"
                        value={ends.rounds}
                        min={1}
                        max={Infinity}
                        lowerLabel="One round less"
                        raiseLabel="One round more"
                        onChange={(rounds) => onChange({ kind: 'rounds', rounds })}
                    />
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    label: { marginBottom: 6, color: colors.dim },
    rounds: { marginTop: 10 },
});
