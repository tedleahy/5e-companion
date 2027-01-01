import { useLayoutEffect, useRef, useState, type Ref, type RefObject } from 'react';
import {
    Keyboard,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    useWindowDimensions,
    View,
    type TextInputInstance,
    type ViewInstance,
} from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { firstName } from '@/characters/display';
import { PrimaryButton } from '@/components/buttons';
import { Block } from '@/components/sheet-blocks/block';
import { focusView } from '@/components/sheet-containers/focus';
import { KeepsFocus } from '@/components/sheet-containers/keeps-focus';
import { SheetSurface } from '@/components/sheet-containers/sheet-surface';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { colors, fonts, offsetShadow, typography } from '@/theme';

import { tidyName, type CustomCondition } from './effects';
import { EndChoices } from './end-choices';
import { StatusFailures } from './status-failures';
import type { useStatus } from './use-status';

type AddConditionProps = {
    sheet: CharacterSheet;
    draft: CustomCondition;
    onChange: (draft: CustomCondition) => void;
    isSaving: boolean;
    failures: ReturnType<typeof useStatus>['failures'];
    returnFocusTo: RefObject<ViewInstance | null>;
    onAdd: () => void;
    onClose: () => void;
};

/**
 * Names a condition that isn't one of the rules' 14, and chooses when it ends. It opens over Status.
 *
 * @param props.sheet - The character.
 * @param props.draft - What's entered so far. Keep it in Status, because an iPhone remounts this at 720.
 * @param props.onChange - Called with the draft after each change.
 * @param props.isSaving - Whether a custom condition is being added. Another can't be until that's done.
 * @param props.failures - Why the last one wasn't added, or may not have been.
 * @param props.returnFocusTo - What gets focus when the player goes back.
 * @param props.onAdd - Adds the draft, whose name isn't blank.
 * @param props.onClose - Called when the player goes back.
 */
export function AddCondition({
    sheet,
    draft,
    onChange,
    isSaving,
    failures,
    returnFocusTo,
    onAdd,
    onClose,
}: AddConditionProps) {
    const addRef = useRef<ViewInstance>(null);
    const nameRef = useRef<TextInputInstance>(null);
    const { width, height } = useWindowDimensions();
    const [isNameFocused, setIsNameFocused] = useState(false);
    const isPhone = useBreakpoint() === 'phone';
    const latestIsPhone = useRef(isPhone);
    useLayoutEffect(() => {
        latestIsPhone.current = isPhone;
    });
    const passFocus = (to: RefObject<ViewInstance | TextInputInstance | null>) => {
        // Crossing 720 replaces every control, and the new container takes focus.
        if (latestIsPhone.current === isPhone) focusView(to.current);
    };
    const name = tidyName(draft.name);
    // It may be on the sheet already, and adding it again would make two.
    const isInDoubt = failures.some(({ text }) => text.mayBeIncluded);
    const canPress = isSaving || (name !== '' && !isInDoubt);
    // Enlarged text can leave the form no height beside a warning, and a field that's squeezed out loses the
    // keyboard. So a warning waits for the keyboard to go, and scrolls when it's long.
    const isTyping = Platform.OS !== 'web' && isNameFocused;
    const warningHeight = height * (width > height ? 0.25 : 0.35);

    const add = () => {
        Keyboard.dismiss();
        onAdd();
    };

    return (
        <SheetSurface
            phone="push"
            title="Add condition"
            subtitle={sheet.name}
            returnFocusTo={returnFocusTo}
            onClose={onClose}
            footer={
                <>
                    {!isTyping && (
                        <ScrollView style={[styles.warning, { maxHeight: warningHeight }]}>
                            <StatusFailures
                                failures={failures}
                                focusControl={() => passFocus(addRef)}
                            />
                        </ScrollView>
                    )}
                    <KeepsFocus works={canPress} onLost={() => passFocus(nameRef)}>
                        <PrimaryButton
                            ref={addRef}
                            label={
                                isSaving
                                    ? 'Saving'
                                    : isInDoubt
                                      ? 'Dismiss the warning first'
                                      : name
                                        ? `Add ${name}`
                                        : 'Enter a name'
                            }
                            disabled={!canPress}
                            onPress={isSaving ? undefined : add}
                        />
                    </KeepsFocus>
                </>
            }
        >
            <View style={styles.card}>
                <Text aria-hidden style={styles.label}>
                    Name
                </Text>
                <NameField
                    ref={nameRef}
                    value={draft.name}
                    focused={isNameFocused}
                    onFocusChange={setIsNameFocused}
                    onChangeText={(text) => onChange({ ...draft, name: text })}
                />
                <Text style={styles.note}>
                    The app shows the name on the plate. It applies no rules for it.
                </Text>
            </View>
            <Block title="Ends" headingLevel={3}>
                <EndChoices ends={draft.ends} onChange={(ends) => onChange({ ...draft, ends })} />
                {draft.ends.kind === 'rounds' && (
                    <Text style={styles.note}>
                        Count a round down in Status at the end of {firstName(sheet.name)}&apos;s
                        turn. The last one removes the condition.
                    </Text>
                )}
            </Block>
        </SheetSurface>
    );
}

type NameFieldProps = {
    ref: Ref<TextInputInstance>;
    value: string;
    focused: boolean;
    onFocusChange: (focused: boolean) => void;
    onChangeText: (text: string) => void;
};

function NameField({ ref, value, focused, onFocusChange, onChangeText }: NameFieldProps) {
    return (
        // Android brings back its own padding when an input's shadow changes, so the box draws it.
        <View style={[styles.field, focused && styles.fieldFocused]}>
            <TextInput
                ref={ref}
                aria-label="Name"
                value={value}
                onChangeText={onChangeText}
                maxLength={MAX_NAME_LENGTH}
                returnKeyType="done"
                // Escape only closes a side panel while focus is in it.
                blurOnSubmit={Platform.OS !== 'web'}
                onFocus={() => onFocusChange(true)}
                onBlur={() => onFocusChange(false)}
                style={[typography.input, styles.input]}
            />
        </View>
    );
}

/** As long as the design system lets it be. Rails takes any length. */
const MAX_NAME_LENGTH = 50;

const styles = StyleSheet.create({
    warning: { flexGrow: 0, marginBottom: 4 },
    // A block without a title.
    card: {
        paddingVertical: 11,
        paddingHorizontal: 12,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    label: { marginBottom: 5, fontFamily: fonts.bold, fontSize: 11.5, color: colors.dim },
    field: {
        minHeight: 44,
        justifyContent: 'center',
        backgroundColor: colors.wash,
        boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
    },
    fieldFocused: { boxShadow: `inset 0 0 0 2px ${colors.structural}` },
    input: {
        minHeight: 44,
        paddingVertical: 10,
        paddingHorizontal: 11,
        color: colors.text,
        // The box shows focus.
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    note: {
        marginTop: 10,
        fontFamily: fonts.medium,
        fontSize: 11.5,
        lineHeight: 16.5,
        color: colors.dim,
    },
});
