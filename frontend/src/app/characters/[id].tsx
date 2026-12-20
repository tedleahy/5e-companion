import { useLocalSearchParams } from 'expo-router';

import { CharacterSheetScreen, parseSheetTab } from '@/screens/character-sheet';

/** One character's sheet, by the character's id and optional initial tab. */
export default function CharacterSheetRoute() {
    const { id, tab } = useLocalSearchParams<{ id: string; tab?: string | string[] }>();

    return <CharacterSheetScreen id={id} initialTab={parseSheetTab(tab)} />;
}
