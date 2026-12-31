import { useQueryClient } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';

import type { CharacterSheet, Resource } from '@/api/character-sheet';
import type { WriteFailure } from '@/api/character-writer';
import { characterSheetQueryKey } from '@/api/characters';
import { ApiError } from '@/api/client';
import { numberWord, ordinal, visibleResources } from '@/characters/display';

import { useCharacterWriter } from './use-character-writer';

/** What a counter says when its last change wasn't saved. */
export type CounterFailure = {
    lead: string;
    detail: string;
    /** The button's label, which is Dismiss when the change can't be made any more. */
    action: 'Try again' | 'Dismiss';
    onAction: () => void;
    /** Whether screen readers hear it here. False when Play shows it too, and says it. */
    announced: boolean;
};

/** A resource with the count to show, and what its control does. */
export type Counter = Resource & {
    /** Saves a new count of uses left. */
    onChange: (count: number) => void;
    failure: CounterFailure | null;
};

/**
 * A character's resources as counters to show and change. Each has the count being saved, if there is
 * one, so everything drawn from them agrees wherever it was changed.
 *
 * @param sheet - The character.
 * @param options.besidePlay - Whether Play shows the same counters beside these. A failure is then
 *   left to Play, unless the change was made here. Defaults to false.
 * @returns Those a sheet shows, in the API's order.
 */
export function useCounters(sheet: CharacterSheet, { besidePlay = false } = {}): Counter[] {
    const client = useQueryClient();
    const [{ saving, failures }, writer] = useCharacterWriter(sheet.id);
    const [changedHere, setChangedHere] = useState<string[]>([]);
    // The writer finishes a save a moment before the screen gets the new sheet. Read from the cache,
    // so that the old count doesn't show in between.
    const latest = useSyncExternalStore(
        (listener) => client.getQueryCache().subscribe(listener),
        () => client.getQueryData<CharacterSheet>(characterSheetQueryKey(sheet.id)) ?? sheet,
    );

    return visibleResources(latest).map((resource) => {
        const path = `resources/${resource.id}` as const;
        const failure = failures[path];

        const onChange = (current: number) => {
            setChangedHere((ids) => [...new Set([...ids, resource.id])]);
            void writer.submit(path, { lock_version: latest.lock_version, current });
        };

        return {
            ...resource,
            current: saving[path]?.current ?? resource.current,
            onChange,
            failure:
                failure && (!besidePlay || changedHere.includes(resource.id))
                    ? counterFailure(resource, failure, {
                          onChange,
                          dismiss: () => writer.dismissFailure(path),
                          announced: !besidePlay,
                      })
                    : null,
        };
    });
}

/**
 * What to say about a failed change, and how to make it again. That counts from the uses there are
 * now, which another device can have changed since.
 *
 * @param resource - The resource as the server last sent it.
 * @param failure - What the player asked for, and why it wasn't saved.
 * @param options.onChange - Saves a new count.
 * @param options.dismiss - Forgets the failure.
 * @param options.announced - Whether screen readers hear it here.
 * @returns Null when the player had already put the use back, so there's nothing to make again.
 */
function counterFailure(
    resource: Resource,
    { reason, error, from, body }: WriteFailure,
    {
        onChange,
        dismiss,
        announced,
    }: { onChange: Counter['onChange']; dismiss: () => void; announced: boolean },
): CounterFailure | null {
    const { current, maximum } = resource;
    const change = (body as { current: number }).current - (from ?? current);
    if (change === 0) return null;

    const uses = Math.abs(change);
    const subject =
        uses === 1
            ? `That ${nounFor(resource)}`
            : `Those ${numberWord(uses)} ${nounFor(resource, true)}`;
    const verb = change < 0 ? 'spent' : 'restored';
    const next = current + change;
    const possible = next >= 0 && (maximum === null || next <= maximum);
    const button = possible
        ? { action: 'Try again' as const, onAction: () => onChange(next) }
        : { action: 'Dismiss' as const, onAction: dismiss };

    if (reason === 'unreachable') {
        return {
            lead: `${subject} may not be saved as ${verb}.`,
            detail: "The app couldn't check.",
            ...button,
            announced,
        };
    }

    const count = `${current}${maximum === null ? '' : ` of ${maximum}`} ${current === 1 ? 'is' : 'are'}`;
    return {
        lead: `${subject} ${uses === 1 ? "wasn't" : "weren't"} saved as ${verb}.`,
        detail:
            reason === 'stale'
                ? `The sheet had just changed. ${count} left now.`
                : `${refusal(error)}${count} still left.`,
        ...button,
        announced,
    };
}

/** What one use of a resource is called. Pact magic's slots are all one level, so it isn't named. */
function nounFor({ kind, slot_level }: Resource, plural = false): string {
    if (kind === 'hit_dice') return plural ? 'hit dice' : 'hit die';
    if (kind === 'other') return plural ? 'uses' : 'use';

    const slot = plural ? 'slots' : 'slot';
    return kind === 'spell_slots' && slot_level !== null
        ? `${ordinal(slot_level)}-level ${slot}`
        : slot;
}

/** The reason a change was refused, with a space after it, when it's one the player can act on. */
function refusal(error: Error | null): string {
    if (!(error instanceof ApiError)) return '';
    if (error.status === 401) return "You're not signed in. ";
    return error.status === 422 ? `${error.message} ` : '';
}
