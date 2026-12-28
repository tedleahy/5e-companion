import { StyleSheet } from 'react-native';

import { Heading } from '@/components/heading';
import { BackLink } from '@/components/sheet-plate/icon-buttons';
import { PlateFrame } from '@/components/sheet-plate/plate-frame';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { colors, typography } from '@/theme';

/**
 * The structural plate across the top of a sheet that hasn't loaded, with the tall plates' Back
 * link and a title.
 *
 * @param props.title - The heading beside Back, such as `Character` while the sheet loads.
 */
export function Plate({ title }: { title: string }) {
    const isPhone = useBreakpoint() === 'phone';

    return (
        <PlateFrame attached={false}>
            <BackLink compact={false} />
            <Heading
                level={1}
                numberOfLines={1}
                style={[isPhone ? typography.nameDesktop : styles.wideTitle, styles.title]}
            >
                {title}
            </Heading>
        </PlateFrame>
    );
}

const styles = StyleSheet.create({
    wideTitle: {
        ...typography.titleDesktop,
        lineHeight: 33,
    },
    title: {
        flex: 1,
        minWidth: 0,
        color: colors.onStructural,
    },
});
