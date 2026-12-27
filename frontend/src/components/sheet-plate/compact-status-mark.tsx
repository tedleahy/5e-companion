import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { MarkButton, type MarkTone } from '@/components/marks';

/** Above this system text size, a one-row plate has no room for a status mark. */
const MAX_FONT_SCALE = 1.3;

type CompactStatusMarkProps = {
    sheet: CharacterSheet;
    onConcentrationPress?: () => void;
    onStatusPress?: () => void;
    whenNone?: ReactNode;
};

/**
 * The one status mark on a compact plate: the most urgent that applies. Above a system text size of
 * 1.3 it's left out, and so is what would replace it.
 *
 * @param props.sheet - The character whose conditions, exhaustion, concentration and inspiration to
 *   choose from.
 * @param props.onConcentrationPress - Runs when the concentration mark is pressed.
 * @param props.onStatusPress - Runs when any other mark is pressed.
 * @param props.whenNone - What to show for a character with no status. Nothing by default.
 */
export function CompactStatusMark({
    sheet,
    onConcentrationPress,
    onStatusPress,
    whenNone = null,
}: CompactStatusMarkProps) {
    const { fontScale } = useWindowDimensions();
    if (fontScale > MAX_FONT_SCALE) return null;

    const status = pickCompactStatus(sheet, { onConcentrationPress, onStatusPress });
    if (!status) return whenNone;

    return (
        <MarkButton
            label={status.label}
            tone={status.tone}
            aria-label={status.ariaLabel}
            opensDialog={status.opensDialog}
            plateControl={status.tone === 'conc' ? 'concentration' : 'status'}
            style={styles.mark}
            onPress={status.onPress}
        />
    );
}

type CompactStatus = {
    label: string;
    tone: MarkTone;
    ariaLabel: string;
    opensDialog: boolean;
    onPress?: () => void;
};

/** Picks the single highest-priority status mark for a compact plate: bad, then conc, then ok. */
function pickCompactStatus(
    sheet: CharacterSheet,
    handlers: { onConcentrationPress?: () => void; onStatusPress?: () => void },
): CompactStatus | null {
    const badLabels = [
        ...sheet.conditions.map((condition) => condition.name),
        ...(sheet.exhaustion_level > 0 ? [`Exhaustion ${sheet.exhaustion_level}`] : []),
    ];

    if (badLabels.length === 1) {
        return {
            label: badLabels[0],
            tone: 'bad',
            ariaLabel: `${badLabels[0]}, open status`,
            opensDialog: true,
            onPress: handlers.onStatusPress,
        };
    }

    if (badLabels.length > 1) {
        const label = `${badLabels[0]} +${badLabels.length - 1}`;
        return {
            label,
            tone: 'bad',
            ariaLabel: `${label}. ${badLabels.join(', ')}, open status`,
            opensDialog: true,
            onPress: handlers.onStatusPress,
        };
    }

    if (sheet.concentration) {
        const { name } = sheet.concentration;
        return {
            label: name,
            tone: 'conc',
            ariaLabel: `Concentrating on ${name}, open ${name}`,
            opensDialog: false,
            onPress: handlers.onConcentrationPress,
        };
    }

    if (sheet.inspiration) {
        return {
            label: 'Inspired',
            tone: 'ok',
            ariaLabel: 'Inspired, open status',
            opensDialog: true,
            onPress: handlers.onStatusPress,
        };
    }

    return null;
}

const styles = StyleSheet.create({
    mark: {
        alignSelf: 'center',
        flexShrink: 1,
        maxWidth: 112,
    },
});
