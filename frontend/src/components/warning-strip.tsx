import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

import { InsetPressable } from './inset-pressable';
import { WarningIcon } from './warning-icon';

type WarningStripProps = {
    lead: string;
    detail: string;
    action?: string;
    warningId?: string;
    inBlock?: boolean;
};

/**
 * A rules warning in the margin. It never blocks anything.
 *
 * @param props.lead - The bold first sentence, saying what's wrong.
 * @param props.detail - The sentence after it.
 * @param props.action - The label of the button that helps, such as `Fix`. Leave it out for a
 *   warning with nothing to press.
 * @param props.warningId - What tells this warning from the others on the page. With it,
 *   `findWarningTwin` can find the button again after the strip is drawn somewhere else.
 * @param props.inBlock - Whether it's inside a block, whose surface is already the card color.
 */
export function WarningStrip({
    lead,
    detail,
    action,
    warningId,
    inBlock = false,
}: WarningStripProps) {
    return (
        <View role="note" testID="warning-strip" style={[styles.strip, inBlock && styles.inBlock]}>
            <View style={styles.icon}>
                <WarningIcon size={16} color={colors.accentText} />
            </View>
            <Text style={styles.text}>
                <Text style={styles.lead}>{lead}</Text> {detail}
            </Text>
            {action !== undefined && (
                <InsetPressable
                    ink="accentText"
                    hitSlop={ACTION_HIT_SLOP}
                    {...warningControlProps(warningId)}
                >
                    <Text style={styles.action}>{action}</Text>
                </InsetPressable>
            )}
        </View>
    );
}

/** Props that name a warning's button, as `plateControlProps` does for a control on a plate. */
function warningControlProps(warningId: string | undefined): object {
    return { dataSet: { warningControl: warningId } };
}

/**
 * Finds the button to move keyboard focus to when a warning's button goes, on the web.
 *
 * @param container - The part of the page that holds the warnings, once the button has gone.
 * @param removed - The element that went, which may have nothing to do with warnings.
 * @returns The same warning's button, or null when there isn't one.
 */
export function findWarningTwin(container: Element, removed: Element): Element | null {
    const warningId = removed.getAttribute('data-warning-control');
    if (!warningId) return null;

    // An id can hold any character, so it can't go in a selector.
    const controls = [...container.querySelectorAll('[data-warning-control]')];
    return (
        controls.find((control) => control.getAttribute('data-warning-control') === warningId) ??
        null
    );
}

// The button is only its text, 14 points tall and 15 wide for "Fix", so it reaches into the space
// around it to answer across 44. The strip's edge is 11 points to the right.
const ACTION_HIT_SLOP = { top: 15, bottom: 15, left: 18, right: 11 };

const styles = StyleSheet.create({
    strip: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 9,
        paddingVertical: 9,
        paddingLeft: 12,
        paddingRight: 11,
        backgroundColor: colors.card,
        borderLeftWidth: 4,
        borderLeftColor: colors.accentText,
    },
    inBlock: {
        backgroundColor: colors.wash,
    },
    icon: {
        marginTop: 1,
    },
    text: {
        flex: 1,
        fontFamily: fonts.regular,
        fontSize: 12,
        lineHeight: 17.5,
        color: colors.text,
    },
    lead: {
        fontFamily: fonts.bold,
    },
    action: {
        fontFamily: fonts.bold,
        fontSize: 11,
        color: colors.accentText,
    },
});
