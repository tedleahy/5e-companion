import { useLocalSearchParams } from 'expo-router';

import { CharacterSheetScreen } from '@/screens/character-sheet';

/** One character's sheet, by the character's id. */
export default function CharacterSheetRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();

    return <CharacterSheetScreen id={id} />;
}
