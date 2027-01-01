import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
    Keyboard,
    Platform,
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
    const { height, fontScale } = useWindowDimensions();
    const [isNameFocused, setIsNameFocused] = useState(false);
    const isPhone = useBreakpoint() === 'phone';
    // Crossing 720 replaces the field, which can go without saying that it has lost focus.
    useEffect(() => () => setIsNameFocused(false), [isPhone]);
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

    const add = () => {
        Keyboard.dismiss();
        onAdd();
    };

    // With less than that, a warning and Add would squeeze out the form, so they scroll with it.
    const isPinned = height >= MIN_PINNED_HEIGHT * fontScale;
    const addRow = (
        <>
            <StatusFailures failures={failures} focusControl={() => passFocus(addRef)} />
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
    );

    return (
        <SheetSurface
            phone="push"
            title="Add condition"
            subtitle={sheet.name}
            returnFocusTo={returnFocusTo}
            onClose={onClose}
            footer={isPinned ? addRow : undefined}
        >
            <View style={styles.card}>
                <Text aria-hidden style={styles.label}>
                    Name
                </Text>
                {/* Android brings back its own padding when an input's shadow changes, so the box draws it. */}
                <View style={[styles.field, isNameFocused && styles.fieldFocused]}>
                    <TextInput
                        ref={nameRef}
                        aria-label="Name"
                        value={draft.name}
                        onChangeText={(text) => onChange({ ...draft, name: text })}
                        maxLength={MAX_NAME_LENGTH}
                        returnKeyType="done"
                        // Escape only closes a side panel while focus is in it.
                        blurOnSubmit={Platform.OS !== 'web'}
                        onFocus={() => setIsNameFocused(true)}
                        onBlur={() => setIsNameFocused(false)}
                        style={[typography.input, styles.input]}
                    />
                </View>
                <Text style={styles.note}>
                    The app shows the name on the plate. It applies no rules for it.
                </Text>
            </View>
            <Block title="Ends" headingLevel={3}>
                <EndChoices
                    ends={draft.ends}
                    // It's been sent with the name. The new row has these choices once it's saved.
                    disabled={isSaving}
                    onChange={(ends) => onChange({ ...draft, ends })}
                />
                {draft.ends.kind === 'rounds' && (
                    <Text style={styles.note}>
                        Count a round down in Status at the end of {firstName(sheet.name)}&apos;s
                        turn. The last one removes the condition.
                    </Text>
                )}
            </Block>
            {!isPinned && <View>{addRow}</View>}
        </SheetSurface>
    );
}

/**
 * The least height, in points at normal text size, that holds the keyboard, a warning about the longest
 * name and Add with the name field still in view.
 */
const MIN_PINNED_HEIGHT = 640;
/** As long as the design system lets it be. Rails takes any length. */
const MAX_NAME_LENGTH = 50;

const styles = StyleSheet.create({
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
