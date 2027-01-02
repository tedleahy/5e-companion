import { useWindowDimensions } from 'react-native';

/** Windows shorter than this have a header of one row, as in `SurfacePage`. */
export const MIN_TALL_HEIGHT = 480;

/** Whether large text in a short window leaves the rest itself little room, as on a phone held sideways. */
export function useIsCramped() {
    const { height, fontScale } = useWindowDimensions();
    return height < MIN_TALL_HEIGHT && fontScale > 1.3;
}
