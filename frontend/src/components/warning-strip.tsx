import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

import { InsetPressable } from './inset-pressable';
import { WarningIcon } from './warning-icon';

type WarningStripProps = {
    lead: string;
    detail: string;
    action?: string;
};

/**
 * A rules warning in the margin. It never blocks anything.
 *
 * @param props.lead - The bold first sentence, saying what's wrong.
 * @param props.detail - The sentence after it.
 * @param props.action - The label of the button that helps, such as `Fix`. Leave it out for a
 *   warning with nothing to press.
 */
export function WarningStrip({ lead, detail, action }: WarningStripProps) {
    return (
        <View role="note" testID="warning-strip" style={styles.strip}>
            <View style={styles.icon}>
                <WarningIcon size={16} color={colors.accentText} />
            </View>
            <Text style={styles.text}>
                <Text style={styles.lead}>{lead}</Text> {detail}
            </Text>
            {action !== undefined && (
                <InsetPressable ink="accentText" hitSlop={ACTION_HIT_SLOP}>
                    <Text style={styles.action}>{action}</Text>
                </InsetPressable>
            )}
        </View>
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
