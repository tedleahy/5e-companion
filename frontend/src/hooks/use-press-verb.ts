import { useBreakpoint } from './use-breakpoint';

/** What a hint calls pressing something: "Click" on desktop, and "Tap" on phones and tablets. */
export function usePressVerb(): 'Click' | 'Tap' {
    return useBreakpoint() === 'desktop' ? 'Click' : 'Tap';
}
