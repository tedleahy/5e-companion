import { use } from 'react';

import type { CharacterSheet, SheetWarning } from '@/api/character-sheet';
import { SurfaceContext } from '@/components/sheet-containers/surface-context';
import { WarningStrip } from '@/components/warning-strip';

import { FailureStrip, useHitPointFailure } from './surfaces/hit-points-failure';

/** What's wrong on a sheet: a change to hit points that failed, then rules warnings in the API's order. */
export function Warnings({ sheet }: { sheet: CharacterSheet }) {
    const ids = warningIds(sheet.warnings);
    return (
        <>
            <LateHitPointFailure sheet={sheet} />
            {sheet.warnings.map((warning, index) => (
                <WarningStrip
                    key={ids[index]}
                    warningId={ids[index]}
                    lead={warning.lead}
                    detail={warning.detail}
                    action={warningAction(warning.code)}
                />
            ))}
        </>
    );
}

/** A change to hit points that failed after its pad had closed. An open pad shows its own. */
function LateHitPointFailure({ sheet }: { sheet: CharacterSheet }) {
    const { opened, open } = use(SurfaceContext);
    const failure = useHitPointFailure(sheet);
    if (!failure || opened?.surface === 'hit-points') return null;

    return (
        <FailureStrip
            lead={failure.lead}
            detail={failure.detail}
            action="Open hit points"
            onAction={() => open('hit-points')}
            warningId="hit-point-failure"
        />
    );
}

/**
 * An id for each warning, in order, which it keeps when a refresh takes away the others. The lead
 * tells apart those without a target. The detail stays out, because its numbers can change. Any that
 * are still the same are numbered.
 */
function warningIds(warnings: SheetWarning[]): string[] {
    const counts: Record<string, number> = {};
    return warnings.map(({ code, target_id, lead }) => {
        const id = `${code}:${target_id ?? ''}:${lead}`;
        counts[id] = (counts[id] ?? 0) + 1;
        return `${id}:${counts[id]}`;
    });
}

/** Picks the action label for a warning code, or leaves it out when the code has no action. */
function warningAction(code: SheetWarning['code']): string | undefined {
    if (code === 'resource_over_maximum') return 'Fix';
    if (code === 'unresolved_reference') return 'Open';
    return undefined;
}
