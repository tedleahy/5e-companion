import { QueryClient, replaceEqualDeep } from '@tanstack/react-query';

import type { CharacterSheet } from './character-sheet';
import { CHARACTER_SHEETS_KEY } from './characters';
import { ApiError, MissingConfigError } from './client';

const MAX_RETRIES = 2;

/**
 * Retries anything but a 4xx or a missing setting, which would fail the same way again.
 *
 * @param failureCount - The number of retries already attempted for this query.
 * @param error - The failure to inspect for a client error or missing setting, which never retry.
 */
export function shouldRetry(failureCount: number, error: Error): boolean {
    if (error instanceof MissingConfigError) return false;
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;

    return failureCount < MAX_RETRIES;
}

/**
 * Keeps the cached sheet when an older one arrives after it, such as a slow refresh that was sent
 * before a change was saved.
 *
 * @param cached - The sheet in the cache, if any.
 * @param arrived - The sheet that a request or a write has just brought.
 */
function newerSheet(cached: unknown, arrived: unknown): unknown {
    const current = cached as CharacterSheet | undefined;
    if (current && (arrived as CharacterSheet).lock_version < current.lock_version) return current;

    return replaceEqualDeep(current, arrived);
}

/**
 * The app's query client. Fails fast on a 4xx, never refetches on window focus, and always sends
 * requests, even when the browser reports it is offline. A cached sheet only ever moves to a newer
 * version.
 */
export function createQueryClient(): QueryClient {
    const client = new QueryClient({
        defaultOptions: {
            queries: {
                retry: shouldRetry,
                // By default, a browser's offline event pauses queries instead of failing them, so the
                // list would spin forever and a search would leave the old list showing without a
                // spinner. Sending anyway lets a dead connection fail into Couldn't load, as it does
                // on native, which never reports itself offline.
                networkMode: 'always',
                // Native doesn't refetch when the app returns to the foreground, so the web build doesn't
                // either when its tab regains focus.
                refetchOnWindowFocus: false,
            },
        },
    });
    // Both a fetch and setQueryData go through this, so no caller can skip the check.
    client.setQueryDefaults(CHARACTER_SHEETS_KEY, { structuralSharing: newerSheet });
    return client;
}
