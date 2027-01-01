import type { ReactNode, RefObject } from 'react';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { focusRings } from '@/components/focus-ring';
import { Heading, type HeadingLevel } from '@/components/heading';
import { HitArea, type HitSlop } from '@/components/hit-area';
import { Paper } from '@/components/paper';
import { usePressFeedback } from '@/hooks/use-press-feedback';
import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, dropShadow, fonts, typography } from '@/theme';

import { useScrollPlace } from './use-scroll-place';

/** Windows shorter than this collapse the header to one row, matching `WideSheetPlate`. */
const MIN_TALL_HEIGHT = 480;
/** Brings the 32×32 icon button up to a 44×44 touch target. */
const ICON_HIT_SLOP: HitSlop = 6;
/** What Back and the gap after it take from the header's row, in points. */
const BACK_WIDTH = 43;
/**
 * The least room a short push gives the character's name and an extra control, at normal text size, in
 * points. When they don't fit side by side, the control goes underneath. A 320-wide phone still has room
 * for each at double the text size.
 */
const MIN_NAME_WIDTH = 115;
const MIN_EXTRA_WIDTH = 145;
/** Caps title growth at Android's double text size so short-window headers stay one row. */
const MAX_TITLE_SCALE = 1.4;
const TITLE_TEXT = { fontSize: typography.nameDesktop.fontSize, lineHeight: 23 };

const ICONS = { close: 'M4 4l8 8M12 4l-8 8', back: 'M10 3 5 8l5 5' };

/** An action row pinned below a surface's body. A function gets what closes the surface. */
export type SurfaceFooter = ReactNode | ((dismiss: () => void) => ReactNode);

type SurfacePageProps = {
    icon: keyof typeof ICONS;
    closeLabel: string;
    closeRef?: RefObject<ViewInstance | null>;
    dismiss: () => void;
    title: string;
    subtitle?: string;
    headerExtra?: ReactNode;
    headingLevel?: HeadingLevel;
    endInset?: number;
    footer?: SurfaceFooter;
    children: ReactNode;
};

/**
 * What a side panel and a full-screen push both hold: a structural header, a body that scrolls, and a
 * footer that doesn't. In a short window a panel's header is one row without the subtitle. A push keeps it.
 *
 * @param props.icon - The header button's picture: `close` for a panel or `back` for a push.
 * @param props.closeLabel - The header button's name.
 * @param props.closeRef - Set to the header button.
 * @param props.dismiss - Closes the surface.
 * @param props.title - The heading.
 * @param props.subtitle - The character's name, under the title.
 * @param props.headerExtra - An extra header control, such as Rest's short and long switch.
 * @param props.headingLevel - The heading's level. Defaults to 2.
 * @param props.endInset - Space to keep clear at the right of the contents, in points. The header and
 *   paper still reach the edge. Defaults to 0.
 * @param props.footer - The action row.
 * @param props.children - The body.
 */
export function SurfacePage({
    icon,
    closeLabel,
    closeRef,
    dismiss,
    title,
    subtitle,
    headerExtra,
    headingLevel = 2,
    endInset = 0,
    footer,
    children,
}: SurfacePageProps) {
    const { height, fontScale } = useWindowDimensions();
    const compact = height < MIN_TALL_HEIGHT;
    const titleScale = useTextScale(MAX_TITLE_SCALE);
    const { pressed, focusVisible, handlers } = usePressFeedback();
    const scrollPlace = useScrollPlace();
    const clearOfEdge = { marginRight: endInset };
    // The plate still names the character beside a panel, but a push covers it.
    const showsSubtitle = subtitle != null && (!compact || icon === 'back');
    const wraps = compact && showsSubtitle;
    const growth = Math.min(fontScale, 2);

    return (
        <Paper style={styles.flex}>
            <View
                testID="surface-header"
                style={[
                    styles.header,
                    compact && styles.headerCompact,
                    wraps && styles.headerWraps,
                ]}
            >
                <View
                    style={[
                        styles.headerRow,
                        compact && styles.headerRowCompact,
                        wraps && { minWidth: BACK_WIDTH + MIN_NAME_WIDTH * growth },
                    ]}
                >
                    <Pressable
                        ref={closeRef}
                        role="button"
                        aria-label={closeLabel}
                        hitSlop={ICON_HIT_SLOP}
                        onPress={dismiss}
                        {...handlers}
                        style={[
                            styles.closeButton,
                            pressed && styles.closeButtonPressed,
                            focusVisible && focusRings.plate,
                        ]}
                    >
                        <HitArea hitSlop={ICON_HIT_SLOP} />
                        <Svg
                            aria-hidden
                            width={16}
                            height={16}
                            viewBox="0 0 16 16"
                            fill="none"
                            strokeWidth={1.8}
                        >
                            <Path d={ICONS[icon]} stroke={colors.onStructural} />
                        </Svg>
                    </Pressable>
                    <View style={styles.identity}>
                        <Heading
                            level={headingLevel}
                            numberOfLines={1}
                            allowFontScaling={false}
                            style={[styles.title, scaleText(TITLE_TEXT, titleScale)]}
                        >
                            {title}
                        </Heading>
                        {showsSubtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
                    </View>
                </View>
                {headerExtra != null && (
                    <View
                        style={[
                            compact && styles.headerExtraCompact,
                            wraps && { minWidth: MIN_EXTRA_WIDTH * growth },
                            clearOfEdge,
                        ]}
                    >
                        {headerExtra}
                    </View>
                )}
            </View>

            <ScrollView
                {...scrollPlace}
                testID="surface-body"
                style={styles.body}
                contentContainerStyle={[styles.bodyContent, clearOfEdge]}
                keyboardShouldPersistTaps="handled"
            >
                {children}
            </ScrollView>

            {footer != null && (
                <View
                    testID="surface-footer"
                    style={[styles.footer, compact && styles.footerCompact, clearOfEdge]}
                >
                    {typeof footer === 'function' ? footer(dismiss) : footer}
                </View>
            )}
        </Paper>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    header: {
        flexShrink: 0,
        paddingVertical: 13,
        paddingHorizontal: 14,
        gap: 10,
        backgroundColor: colors.structural,
        boxShadow: dropShadow(5, 'accent'),
        zIndex: 3,
    },
    headerCompact: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 6,
        paddingHorizontal: 12,
        gap: 10,
    },
    headerWraps: { flexWrap: 'wrap' },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    headerRowCompact: { flex: 1, minWidth: 0 },
    closeButton: {
        position: 'relative',
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    closeButtonPressed: { boxShadow: `inset 0 0 0 2px ${colors.onStructural}` },
    identity: { flex: 1, minWidth: 0 },
    title: { ...typography.nameDesktop, color: colors.onStructural },
    subtitle: { marginTop: 2, fontFamily: fonts.medium, fontSize: 12, color: colors.onStructural },
    headerExtraCompact: { flex: 2, minWidth: 0 },
    body: { flex: 1, minHeight: 0 },
    bodyContent: { paddingTop: 17, paddingHorizontal: 12, paddingBottom: 16, gap: 13 },
    footer: { flexShrink: 0, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 },
    footerCompact: { paddingTop: 8, paddingBottom: 12 },
});
