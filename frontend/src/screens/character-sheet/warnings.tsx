import type { SheetWarning } from '@/api/character-sheet';
import { WarningStrip } from '@/components/warning-strip';

/** A sheet's rules warnings, in the API's order. */
export function Warnings({ warnings }: { warnings: SheetWarning[] }) {
    return warnings.map((warning, index) => (
        <WarningStrip
            key={`${warning.code}:${warning.target_id ?? ''}:${index}`}
            lead={warning.lead}
            detail={warning.detail}
            action={warningAction(warning.code)}
        />
    ));
}

/** Picks the action label for a warning code, or leaves it out when the code has no action. */
function warningAction(code: SheetWarning['code']): string | undefined {
    if (code === 'resource_over_maximum') return 'Fix';
    if (code === 'unresolved_reference') return 'Open';
    return undefined;
}
