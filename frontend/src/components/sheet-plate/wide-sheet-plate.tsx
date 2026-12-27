import { Fragment, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { sheetSubtitle } from '@/characters/display';
import { CharacterToken } from '@/components/character-token';
import { Heading } from '@/components/heading';
import { useBreakpoint, type Breakpoint } from '@/hooks/use-breakpoint';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, fonts, typography } from '@/theme';

import { CompactStatusMark } from './compact-status-mark';
import { ConditionButton } from './condition-button';
import { BackLink, MenuButton } from './icon-buttons';
import { PlateFrame, SHEET_MAX_WIDTH } from './plate-frame';
import { RestButton } from './rest-button';
import type { SheetPlateProps } from './sheet-plate';
import { StatRail } from './stat-rail';
import { StatusMarks } from './status-marks';
import { VitalsCutout } from './vitals-cutout';

type PlatePart =
    'back' | 'token' | 'identity' | 'mark' | 'vitals' | 'rail' | 'rest' | 'menu' | 'rowBreak';

type Layout = Exclude<Breakpoint, 'phone'> | 'compact';

/** The parts of the plate in reading order, for each layout. */
const LAYOUTS: Record<Layout, PlatePart[]> = {
    tablet: ['back', 'token', 'identity', 'rest', 'menu', 'rowBreak', 'vitals', 'rail'],
    tabletLandscape: ['back', 'token', 'identity', 'rail', 'rest', 'menu', 'rowBreak', 'vitals'],
    desktop: ['back', 'token', 'identity', 'vitals', 'rail', 'rest', 'menu'],
    compact: ['back', 'identity', 'mark', 'vitals', 'rail', 'rest', 'menu'],
};

/**
 * Wide windows shorter than this get the compact plate, in points. Every phone held sideways is
 * shorter, and every tablet is taller.
 */
const MIN_TALL_HEIGHT = 480;

/** The most the name grows with the system text size. Brenna's still fits at 720 points. */
const MAX_NAME_SCALE = 1.4;

type WideSheetPlateProps = SheetPlateProps & { compact?: boolean };

/**
 * The header plate for windows from 720 points wide. It has everything `SheetPlate` does, in one row
 * on desktop and two on a tablet, and stays the same while the sheet scrolls. A short window, such as
 * a phone held sideways, gets one compact row without the token, class line and meter, and with only
 * the most urgent mark.
 *
 * @param props - What `SheetPlate` takes, with the same meanings and defaults, and `compact`: whether
 *   to draw the compact row. That defaults to whether the window is under 480 points tall.
 */
export function WideSheetPlate(props: WideSheetPlateProps) {
    const { sheet, headingLevel = 1, attached = true, testID } = props;
    const breakpoint = useBreakpoint();
    const { width, height, fontScale } = useWindowDimensions();
    const nameScale = useTextScale(MAX_NAME_SCALE);
    const compact = props.compact ?? height < MIN_TALL_HEIGHT;
    const layout = compact ? 'compact' : pickLayout(breakpoint, fontScale > 1);

    const parts: Record<PlatePart, ReactNode> = {
        back: <BackLink compact={false} />,
        token: (
            <CharacterToken
                name={sheet.name}
                size={64}
                ink={sheet.token_ink}
                level={sheet.total_level}
                onPlate
            />
        ),
        identity: (
            <View style={styles.identity}>
                <Heading
                    level={headingLevel}
                    numberOfLines={1}
                    allowFontScaling={false}
                    style={[
                        styles.name,
                        compact && typography.namePhone,
                        scaleText(compact ? COMPACT_NAME_TEXT : NAME_TEXT, nameScale),
                    ]}
                >
                    {sheet.name}
                </Heading>
                {!compact && (
                    <>
                        <Text style={styles.subtitle}>{sheetSubtitle(sheet)}</Text>
                        <StatusMarks
                            sheet={sheet}
                            onConcentrationPress={props.onConcentrationPress}
                            onStatusPress={props.onStatusPress}
                            style={styles.marks}
                        />
                    </>
                )}
            </View>
        ),
        mark: (
            <CompactStatusMark
                sheet={sheet}
                onConcentrationPress={props.onConcentrationPress}
                onStatusPress={props.onStatusPress}
                whenNone={
                    <ConditionButton onPress={props.onStatusPress} style={styles.condition} />
                }
            />
        ),
        vitals: (
            <VitalsCutout
                hitPoints={sheet.hit_points}
                size={compact ? 'compact' : 'default'}
                onPress={props.onVitalsPress}
                style={
                    layout === 'desktop'
                        ? { flexGrow: 0, width: width < SHEET_MAX_WIDTH ? 370 : 420 }
                        : !compact && styles.fillsRow
                }
            />
        ),
        rail: (
            <StatRail
                sheet={sheet}
                onArmorPress={props.onArmorPress}
                onInitiativePress={props.onInitiativePress}
                onSpeedPress={props.onSpeedPress}
                onFourthTilePress={props.onFourthTilePress}
                tileStyle={[styles.tile, compact && styles.compactTile]}
            />
        ),
        rest: <RestButton onPress={props.onRestPress} />,
        menu: <MenuButton onPress={props.onMenuPress} />,
        rowBreak: <View testID="plate-row-break" style={styles.rowBreak} />,
    };

    return (
        <PlateFrame attached={attached} compact={compact} testID={testID}>
            {/* Keyed siblings, rather than a View for each row, so that a control which changes rows
                as the window resizes keeps its focus. */}
            {LAYOUTS[layout].map((part) => (
                <Fragment key={part}>{parts[part]}</Fragment>
            ))}
        </PlateFrame>
    );
}

/**
 * The layout for a window that isn't short. Enlarged text takes the next narrower one, which leaves
 * the name more of its row.
 */
function pickLayout(breakpoint: Breakpoint, enlarged: boolean): Layout {
    if (breakpoint === 'desktop') return enlarged ? 'tabletLandscape' : 'desktop';
    if (breakpoint === 'tabletLandscape' && !enlarged) return 'tabletLandscape';
    return 'tablet';
}

// The name's size on each plate before the system text size is applied.
const NAME_TEXT = { fontSize: typography.titleDesktop.fontSize, lineHeight: 33 };
const COMPACT_NAME_TEXT = { fontSize: typography.namePhone.fontSize, lineHeight: 21 };

const styles = StyleSheet.create({
    identity: {
        flex: 1,
        minWidth: 0,
    },
    name: {
        ...typography.titleDesktop,
        color: colors.onStructural,
    },
    subtitle: {
        marginTop: 3,
        fontFamily: fonts.medium,
        fontSize: 13,
        color: colors.onStructural,
    },
    marks: {
        marginTop: 10,
    },
    condition: {
        alignSelf: 'center',
    },
    // Grows from no width, like `flex: 1`. But with `flex` or `flexBasis`, a tablet would keep
    // starting from the desktop width after a resize, which pushes the rail onto a third row.
    fillsRow: {
        flexGrow: 1,
        width: 0,
    },
    tile: {
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto',
        minWidth: 86,
    },
    compactTile: {
        minWidth: 44,
    },
    // Too wide to share a row, so what follows starts the next one. The marks answer to touches a
    // little below themselves, which this would otherwise cover.
    rowBreak: {
        width: '100%',
        height: 12,
        pointerEvents: 'none',
    },
});
