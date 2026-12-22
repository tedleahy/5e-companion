import { Platform, Text } from 'react-native';

import { useAnnouncement } from '@/hooks/use-announcement';

import { VisuallyHidden } from './visually-hidden';

/**
 * Announces a settled search outcome. The empty web region stays mounted so its later text is read.
 *
 * @param props.message - The settled outcome, or null while typing, loading, or showing results.
 */
export function SearchResultsStatus({ message }: { message: string | null }) {
    useAnnouncement(message);

    if (Platform.OS !== 'web') return null;

    return (
        <VisuallyHidden accessible role="status">
            <Text>{message}</Text>
        </VisuallyHidden>
    );
}
