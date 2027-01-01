import type { Ref } from 'react';
import {
    StyleSheet,
    Text,
    type StyleProp,
    type TextStyle,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';

import { colors, typography, type ShadowDepth } from '@/theme';

import { InsetPressable } from './inset-pressable';
import { PrintPressable } from './print-pressable';

type ButtonProps = {
    label: string;
    ref?: Ref<ViewInstance>;
    onPress?: () => void;
    'aria-label'?: string;
    onPlate?: boolean;
    style?: StyleProp<ViewStyle>;
};

type PrimaryButtonProps = ButtonProps & {
    size?: 'large' | 'medium';
    disabled?: boolean;
    onFocus?: () => void;
    onBlur?: () => void;
};

/**
 * Primary button used for key actions in the app.
 *
 * @param props - The button content, appearance, and forwarded press options.
 * @param props.label - The visible action label.
 * @param props.ref - Set to the button, such as for a pad it opens to give focus back to.
 * @param props.size - The button size that selects padding, text, and touch-target spacing.
 * @param props.disabled - Whether the action can't be taken yet, which draws it flat. Say why nearby.
 *   Defaults to false.
 * @param props.style - Additional styles for the button surface.
 * @param props.onPress - Runs the action when pressed. Leave unset until the action exists; the
 *   button still looks and responds as enabled.
 * @param props['aria-label'] - The action name announced by screen readers when it differs from
 *   the visible label.
 * @param props.onPlate - Whether the button sits on the structural plate and needs a light focus ring.
 * @param props.onFocus - Runs when the button gets focus. On a phone a tap doesn't focus it.
 * @param props.onBlur - Runs when the button loses focus.
 */
export function PrimaryButton({
    label,
    size = 'large',
    disabled = false,
    style,
    ...props
}: PrimaryButtonProps) {
    return (
        <PrintPressable
            {...props}
            role="button"
            disabled={disabled}
            depth={5}
            shadowToken="structural"
            // The medium face is about 42 points tall, so its hit area reaches a little past it.
            hitSlop={size === 'medium' ? 2 : undefined}
            style={[
                styles.primary,
                size === 'large' ? styles.primaryLarge : styles.primaryMedium,
                disabled && styles.primaryDisabled,
                style,
            ]}
        >
            <Text
                style={[
                    size === 'large'
                        ? typography.buttonPrimaryLarge
                        : typography.buttonPrimaryMedium,
                    styles.primaryText,
                    disabled && styles.primaryDisabledText,
                ]}
            >
                {label}
            </Text>
        </PrintPressable>
    );
}

/** The secondary button sizes. */
type SecondarySize = 'small' | 'medium' | 'large';

const SECONDARY_SIZES: Record<
    SecondarySize,
    { depth: ShadowDepth; box: ViewStyle; text: TextStyle; hitSlop?: number }
> = {
    // Shorter than 44 points, so the hit area reaches past its edges.
    small: {
        depth: 3,
        box: { paddingVertical: 8, paddingHorizontal: 12 },
        text: typography.buttonSecondarySmall,
        hitSlop: 4,
    },
    medium: {
        depth: 3,
        box: { paddingVertical: 9, paddingHorizontal: 14 },
        text: typography.buttonSecondary,
        hitSlop: 4,
    },
    // 44 points tall, a full touch target, so it needs no extra hit area.
    large: {
        depth: 4,
        box: { minHeight: 44, paddingHorizontal: 13 },
        text: typography.buttonSecondary,
    },
};

type SecondaryButtonProps = ButtonProps & {
    size: SecondarySize;
    role?: 'button' | 'link';
};

/**
 * A secondary action on a card-colored face with a structural outline and an accent shadow.
 *
 * @param props - The button content, appearance, and forwarded press options.
 * @param props.label - The visible action label.
 * @param props.ref - Set to the button, such as for a pad it opens to give focus back to.
 * @param props.size - The button size that selects padding, text, and touch-target spacing.
 * @param props.style - Additional styles for the button surface.
 * @param props.onPress - Runs the action when pressed. Leave unset until the action exists; the
 *   button still looks and responds as enabled.
 * @param props['aria-label'] - The action name announced by screen readers when it differs from
 *   the visible label.
 * @param props.onPlate - Whether the button sits on the structural plate and needs a light focus ring.
 * @param props.role - The accessible role, using link when the action opens another screen.
 */
export function SecondaryButton({
    label,
    size,
    role = 'button',
    style,
    ...props
}: SecondaryButtonProps) {
    const { depth, box, text, hitSlop } = SECONDARY_SIZES[size];

    return (
        <PrintPressable
            {...props}
            role={role}
            depth={depth}
            hitSlop={hitSlop}
            style={[styles.secondary, box, style]}
        >
            <Text numberOfLines={1} style={[text, styles.secondaryText]}>
                {label}
            </Text>
        </PrintPressable>
    );
}

type DangerButtonProps = Omit<ButtonProps, 'onPlate'> & { size?: 'medium' | 'small' };

/**
 * Removes something, or ends in death. It's outlined in the warning ink and flat, so that it never
 * looks like the main action.
 *
 * @param props - The button content, appearance, and forwarded press options.
 * @param props.label - The visible action label.
 * @param props.ref - Set to the button, such as for a pad it opens to give focus back to.
 * @param props.size - `medium` for a button on its own line, or `small` for one on a card or beside
 *   another button. Defaults to medium.
 * @param props.style - Additional styles for the button surface.
 * @param props.onPress - Runs the action when pressed. Leave unset until the action exists; the
 *   button still looks and responds as enabled.
 * @param props['aria-label'] - The action name announced by screen readers when it differs from
 *   the visible label.
 */
export function DangerButton({ label, size = 'medium', style, ...props }: DangerButtonProps) {
    const isSmall = size === 'small';
    return (
        <InsetPressable
            {...props}
            ink="accentText"
            // The small face is about 36 points tall, and its hit area starts inside its border.
            hitSlop={isSmall ? 6 : undefined}
            style={[styles.danger, isSmall ? styles.dangerSmall : styles.dangerMedium, style]}
        >
            <Text
                style={[
                    isSmall ? typography.buttonSecondary : typography.buttonPrimaryMedium,
                    styles.dangerText,
                ]}
            >
                {label}
            </Text>
        </InsetPressable>
    );
}

const styles = StyleSheet.create({
    primary: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.accent,
    },
    primaryLarge: {
        padding: 14,
    },
    primaryMedium: {
        paddingVertical: 12,
        paddingHorizontal: 20,
    },
    primaryText: {
        textAlign: 'center',
        color: colors.onAccent,
    },
    primaryDisabled: {
        backgroundColor: 'transparent',
        boxShadow: `inset 0 0 0 2px ${colors.rule}`,
    },
    primaryDisabledText: {
        color: colors.dim,
    },
    secondary: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
    },
    secondaryText: {
        color: colors.structural,
    },
    danger: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.accentText,
    },
    dangerMedium: {
        minHeight: 46,
        padding: 10,
    },
    dangerSmall: {
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    dangerText: {
        textAlign: 'center',
        color: colors.accentText,
    },
});
