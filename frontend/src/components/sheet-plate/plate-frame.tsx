import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useSidePadding } from '@/hooks/use-side-padding';
import { colors, dropShadow } from '@/theme';

/** The widest a sheet's contents get, in points. Past it only the backgrounds keep growing. */
export const SHEET_MAX_WIDTH = 1440;

type PlateFrameProps = {
    attached: boolean;
    compact?: boolean;
    testID?: string;
    children: ReactNode;
};

/**
 * The structural band behind a header plate, as wide as its parent. It lays its children out in a
 * centered row, with the padding and gaps for the window's width. Rows wrap, and don't add a gap
 * between them. A cutout or navigation bar at the side narrows the row, but not the band.
 *
 * @param props.attached - Whether something hangs off the plate, which then has no shadow of its own.
 * @param props.compact - Whether it's a one-row plate, which never wraps and has less space above,
 *   below and between its parts. Its sides stay in line with the strip. Defaults to false.
 * @param props.testID - Optional test identifier on the band.
 * @param props.children - The parts of the plate, in reading order.
 */
export function PlateFrame({ attached, compact = false, testID, children }: PlateFrameProps) {
    const breakpoint = useBreakpoint();
    const { width } = useWindowDimensions();
    const sidePadding = useSidePadding();
    // Narrow desktops give up space between the parts, so that a long name still fits.
    const tight = breakpoint === 'desktop' && width < SHEET_MAX_WIDTH;

    return (
        <View
            testID={testID}
            style={[styles.band, sidePadding, !attached && { boxShadow: dropShadow(5, 'accent') }]}
        >
            <View
                style={[
                    styles.contents,
                    styles[breakpoint],
                    tight && styles.tight,
                    compact && styles.compact,
                ]}
            >
                {children}
            </View>
        </View>
    );
}

/** Both tablet layouts space the plate alike. */
const TABLET = {
    columnGap: 18,
    paddingTop: 14,
    paddingRight: 28,
    paddingBottom: 16,
    paddingLeft: 16,
};

const styles = StyleSheet.create({
    band: {
        backgroundColor: colors.structural,
    },
    contents: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        alignSelf: 'center',
        width: '100%',
        maxWidth: SHEET_MAX_WIDTH,
    },
    phone: {
        columnGap: 11,
        paddingVertical: 13,
        paddingHorizontal: 14,
    },
    tablet: TABLET,
    tabletLandscape: TABLET,
    desktop: {
        columnGap: 18,
        paddingVertical: 16,
        paddingRight: 34,
        paddingLeft: 22,
    },
    tight: {
        columnGap: 12,
    },
    compact: {
        flexWrap: 'nowrap',
        columnGap: 9,
        paddingTop: 6,
        paddingBottom: 6,
    },
});
