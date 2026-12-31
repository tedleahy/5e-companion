import { QueryClientProvider } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type ViewInstance } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { createQueryClient } from '@/api/query-client';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { colors, typography } from '@/theme';

import { CharacterSheetScreen } from './character-sheet';
import type { SurfaceContent, SurfaceProps } from './character-sheet/surfaces';
import { StatusPad } from './character-sheet/surfaces/status';

/**
 * The real character sheet with stand-in pads, for trying how surfaces open, replace each other and
 * close. Delete each pad once the player app has the real one, as Status is.
 *
 * @param props.sheet - The character to show. Rails doesn't have it, so changes to it aren't saved.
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

function RestPad({ sheet, onClose }: SurfaceProps) {
    const [rolled, setRolled] = useState<string | null>(null);
    // Kept here, because turning an iPhone remounts a nested pad.
    const [total, setTotal] = useState('11');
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
                                    setRolled(total);
                                    dismiss();
                                }}
                            />
                        )}
                    >
                        <Field label="Total" value={total} onChange={setTotal} />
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
