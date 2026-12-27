import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { MarkButton, type MarkTone } from '@/components/marks';

import type { PlateStatus } from './plate-control';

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
            plateStatus={status.plateStatus}
            style={styles.mark}
            onPress={status.onPress}
        />
    );
}

type CompactStatus = {
    /** Which status it is, as `plateControlProps` takes it. Left out when it stands for several. */
    plateStatus?: PlateStatus;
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
    const bad: { plateStatus: PlateStatus; label: string }[] = sheet.conditions.map(
        ({ key, name }) => ({ plateStatus: `condition:${key}`, label: name }),
    );
    if (sheet.exhaustion_level > 0) {
        bad.push({ plateStatus: 'exhaustion', label: `Exhaustion ${sheet.exhaustion_level}` });
    }

    if (bad.length === 1) {
        const [{ plateStatus, label }] = bad;
        return {
            plateStatus,
            label,
            tone: 'bad',
            ariaLabel: `${label}, open status`,
            opensDialog: true,
            onPress: handlers.onStatusPress,
        };
    }

    if (bad.length > 1) {
        const label = `${bad[0].label} +${bad.length - 1}`;
        return {
            label,
            tone: 'bad',
            ariaLabel: `${label}. ${bad.map((status) => status.label).join(', ')}, open status`,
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
            plateStatus: 'inspiration',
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
