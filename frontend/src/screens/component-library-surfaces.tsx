import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type RefObject } from 'react';
import { StyleSheet, Text, TextInput, View, type ViewInstance } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { createQueryClient } from '@/api/query-client';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { colors, typography } from '@/theme';

import { CharacterSheetScreen } from './character-sheet';
import type { SurfaceContent, SurfaceProps } from './character-sheet/surfaces';

/**
 * The real character sheet with stand-in pads, for trying how surfaces open, replace each other and
 * close. Delete each pad once the player app has the real one.
 *
 * @param props.sheet - The character to show. Changes are kept in memory until the page reloads.
 */
export function SurfaceExercise({ sheet }: { sheet: CharacterSheet }) {
    const [client] = useState(() => {
        const queryClient = createQueryClient();
        const { queries } = queryClient.getDefaultOptions();
        // There's no such character to ask Rails for.
        queryClient.setDefaultOptions({ queries: { ...queries, staleTime: Infinity } });
        queryClient.setQueryData(characterSheetQueryKey(sheet.id), sheet);
        return queryClient;
    });

    return (
        <QueryClientProvider client={client}>
            <CharacterSheetScreen id={sheet.id} surfaces={PADS} />
        </QueryClientProvider>
    );
}

const PADS: SurfaceContent = { 'hit-points': HitPointPad, status: StatusPad, rest: RestPad };

function HitPointPad({ sheet, onClose }: SurfaceProps) {
    const [amount, setAmount] = useState('');

    return (
        <SheetSurface phone="sheet" title="Hit points" subtitle={sheet.name} onClose={onClose}>
            <Field label="Amount" value={amount} onChange={setAmount} />
        </SheetSurface>
    );
}

function StatusPad({ sheet, onClose }: SurfaceProps) {
    const client = useQueryClient();
    const [isAdding, setIsAdding] = useState(false);
    const [name, setName] = useState('');
    const customRef = useRef<ViewInstance>(null);

    const toggleInspiration = () =>
        client.setQueryData(characterSheetQueryKey(sheet.id), {
            ...sheet,
            inspiration: !sheet.inspiration,
        });

    const addCondition = () => {
        const label = name.trim();
        // A mark is told apart by its key, so the same name twice is one mark.
        const key = label.toLowerCase();
        client.setQueryData(characterSheetQueryKey(sheet.id), {
            ...sheet,
            conditions: [
                ...sheet.conditions.filter((condition) => condition.key !== key),
                { key, name: label, instances: 1, effects: [] },
            ],
        });
    };

    return (
        <SheetSurface
            phone="sheet"
            title="Status"
            subtitle={sheet.name}
            onClose={onClose}
            nested={
                isAdding && (
                    <AddConditionPad
                        subtitle={sheet.name}
                        name={name}
                        onChangeName={setName}
                        onAdd={addCondition}
                        returnFocusTo={customRef}
                        onClose={() => setIsAdding(false)}
                    />
                )
            }
        >
            <SecondaryButton
                size="large"
                label={sheet.inspiration ? 'Spend inspiration' : 'Gain inspiration'}
                onPress={toggleInspiration}
            />
            <SecondaryButton
                ref={customRef}
                size="large"
                label="Custom"
                onPress={() => {
                    setName('');
                    setIsAdding(true);
                }}
            />
        </SheetSurface>
    );
}

type AddConditionPadProps = {
    subtitle: string;
    name: string;
    onChangeName: (name: string) => void;
    onAdd: () => void;
    returnFocusTo: RefObject<ViewInstance | null>;
    onClose: () => void;
};

/** Its name is kept in `StatusPad`, because turning an iPhone remounts a nested pad. */
function AddConditionPad({ name, onChangeName, onAdd, ...surface }: AddConditionPadProps) {
    return (
        <SheetSurface
            phone="push"
            title="Add condition"
            {...surface}
            footer={(dismiss) => (
                <PrimaryButton
                    label={`Add ${name}`}
                    onPress={() => {
                        if (!name.trim()) return;
                        onAdd();
                        dismiss();
                    }}
                />
            )}
        >
            <Field label="Name" value={name} onChange={onChangeName} />
        </SheetSurface>
    );
}

function RestPad({ sheet, onClose }: SurfaceProps) {
    const [rolled, setRolled] = useState<number | null>(null);
    const [isRolling, setIsRolling] = useState(false);
    const rollRef = useRef<ViewInstance>(null);

    return (
        <SheetSurface
            phone="push"
            title="Rest"
            subtitle={sheet.name}
            headerExtra={<Text style={[typography.smallLabel, styles.onPlate]}>Short rest</Text>}
            onClose={onClose}
            footer={(dismiss) => <PrimaryButton label="Take a short rest" onPress={dismiss} />}
            nested={
                isRolling && (
                    <SheetSurface
                        phone="sheet"
                        title="Roll"
                        subtitle={sheet.name}
                        returnFocusTo={rollRef}
                        onClose={() => setIsRolling(false)}
                        footer={(dismiss) => (
                            <PrimaryButton
                                label="Use this roll"
                                onPress={() => {
                                    setRolled(11);
                                    dismiss();
                                }}
                            />
                        )}
                    >
                        <Text style={[typography.body, styles.text]}>6 and 5 on two d8s</Text>
                    </SheetSurface>
                )
            }
        >
            <SecondaryButton
                ref={rollRef}
                size="large"
                label="Roll 2d8"
                onPress={() => setIsRolling(true)}
            />
            <Text style={[typography.body, styles.text]}>
                {rolled === null ? 'Nothing rolled' : `Rolled ${rolled}`}
            </Text>
            {sheet.resources.map(({ id, name }) => (
                <Text key={id} style={[typography.rowName, styles.row]}>
                    {name}
                </Text>
            ))}
        </SheetSurface>
    );
}

type FieldProps = { label: string; value: string; onChange: (value: string) => void };

function Field({ label, value, onChange }: FieldProps) {
    return (
        <View style={styles.field}>
            <Text style={[typography.smallLabel, styles.text]}>{label}</Text>
            <TextInput
                aria-label={label}
                value={value}
                onChangeText={onChange}
                style={[typography.input, styles.input]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    onPlate: { color: colors.onStructural },
    text: { color: colors.text },
    // Tall enough for the list to scroll in any window.
    row: { minHeight: 72, color: colors.text },
    field: { gap: 6 },
    input: {
        minHeight: 44,
        paddingHorizontal: 11,
        paddingVertical: 9,
        backgroundColor: colors.wash,
        borderWidth: 1.5,
        borderColor: colors.rule,
        color: colors.text,
    },
});
