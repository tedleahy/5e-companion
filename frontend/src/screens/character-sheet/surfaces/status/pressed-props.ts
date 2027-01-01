import { Platform } from 'react-native';

/**
 * Props that tell a screen reader whether a button that stays pressed is on. Only the web has a state for
 * that. TalkBack says that it's selected.
 */
export function pressedProps(on: boolean): object {
    return Platform.OS === 'web' ? { 'aria-pressed': on } : { 'aria-selected': on };
}
