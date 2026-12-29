import { hashKey, type QueryClient } from '@tanstack/react-query';

import type { CharacterSheet, Money, StandardConditionKey } from './character-sheet';
import type { MoneyWrite, SheetWrites, StatusWrite } from './character-sheet-writes';
import {
    CHARACTER_LISTS_KEY,
    characterSheetQueryKey,
    fetchCharacterSheet,
    sameApartFromVersion,
    sendSheetWrite,
} from './characters';
import { ApiError, MissingConfigError } from './client';

/** How long to wait for a reply. Without a limit, one lost request would hold up every later one. */
const REPLY_LIMIT_MS = 15_000;

/** A request that changes a sheet, by its path under the character, such as `money`. */
export type WritePath = keyof SheetWrites;

type MoneyTarget = `money/${keyof Money}`;
type StatusTarget =
    | 'status/inspiration'
    | 'status/exhaustion'
    /** Adding a condition. What happens to it afterwards is under its effect. */
    | `status/conditions/${StandardConditionKey}`
    | 'status/custom_condition'
    /** An effect the sheet has, by its id, including the spell being concentrated on. */
    | `status/effects/${string}`;

/**
 * What a change is to, such as `money/gold`. Money and Status each send every change to one path, so
 * the path alone would let a change to one coin or condition hide another's.
 */
export type WriteTarget = Exclude<WritePath, 'money' | 'status'> | MoneyTarget | StatusTarget;

/** The body of a change to a target. */
type TargetBody<Target extends WriteTarget> = Target extends WritePath
    ? SheetWrites[Target]
    : Target extends MoneyTarget
      ? MoneyWrite
      : StatusWrite;

/** Why a change wasn't saved, as far as the app can tell. */
export type WriteFailure = {
    /**
     * - `refused`: it wasn't made. When Rails gave a sentence for the player, `error` has it.
     * - `stale`: it wasn't made, because the sheet had changed. The sheet is now the newer one.
     * - `unconfirmed`: the reply was lost. The sheet has been fetched since, so it shows whether the
     *   change was made.
     * - `unreachable`: the sheet couldn't be fetched, so neither the change nor the sheet can be
     *   relied on. The next change of any kind starts by fetching it.
     */
    reason: 'refused' | 'stale' | 'unconfirmed' | 'unreachable';
    /** What went wrong. Null when the sheet was already known to be newer, so nothing was sent. */
    error: Error | null;
    /** What the player asked for, to show again. */
    body: SheetWrites[WritePath];
};

/** What a character's controls show while changes are being saved. */
export type CharacterWriterState = {
    /** The latest change being saved or waiting its turn, by target. A counter shows its count. */
    saving: { readonly [Target in WriteTarget]?: TargetBody<Target> };
    /** The last failure by target, until another attempt or `dismissFailure`. */
    failures: { readonly [Target in WriteTarget]?: WriteFailure };
    notes: {
        /** The note as typed, until Rails has that text. Null when the sheet's own note is shown. */
        draft: string | null;
        /** Whether Rails has everything typed. False again as soon as typing resumes. */
        saved: boolean;
        /**
         * The note from another device that a save would lose. Until the player chooses one with
         * `keepSavedNote` or `overwriteSavedNote`, no note is saved.
         */
        conflict: { saved: string | null } | null;
    };
};

/** A change being saved or waiting its turn. */
type Change = {
    path: WritePath;
    target: WriteTarget;
    body: SheetWrites[WritePath];
    /** Resolves to the sheet once saved, or to null if it wasn't. */
    done: Promise<CharacterSheet | null>;
    finish: (sheet: CharacterSheet | null) => void;
};

/** A failure before it's matched with its change. */
type Outcome = Omit<WriteFailure, 'body'>;

export type CharacterWriter = ReturnType<typeof createCharacterWriter>;

/** Each app's writers by character id. They outlive the screen, and so do the drafts in them. */
const writers = new WeakMap<QueryClient, Map<string, CharacterWriter>>();

/** The one writer for a character, which is the same each time it's asked for. */
export function characterWriter(client: QueryClient, id: string): CharacterWriter {
    const byId = writers.get(client) ?? new Map<string, CharacterWriter>();
    writers.set(client, byId);

    const writer = byId.get(id) ?? createCharacterWriter(client, id);
    byId.set(id, writer);
    return writer;
}

/**
 * Saves the changes to one character in turn, and puts each sheet that comes back in the query cache.
 * After a conflict or a lost reply it fetches the sheet, and leaves another try to the player.
 *
 * @param client - Holds the sheet and the character lists.
 * @param id - The character, whose sheet has to be loaded before anything is changed.
 */
function createCharacterWriter(client: QueryClient, id: string) {
    const queryKey = characterSheetQueryKey(id);
    const listeners = new Set<() => void>();
    let state: CharacterWriterState = {
        saving: {},
        failures: {},
        notes: { draft: null, saved: false, conflict: null },
    };

    /** The change being saved, then those waiting. */
    const queue: Change[] = [];
    /** The version that each of our own saves replaced, with the one it led to. */
    const ownVersions = new Map<number, number>();
    /** The last change saved on each path, as it was submitted, to know a repeat of it. */
    const lastSaved = new Map<WritePath, string>();
    /** True when the sheet may be out of date and couldn't be fetched. */
    let refreshDue = false;
    /** The hit points the lists were last known to show. */
    let listedHitPoints: string;
    /**
     * What the saved note can be without a conflict: the one the draft grew from, or was chosen to
     * overwrite, and any text sent since whose reply was lost, because that can still turn up.
     */
    let ownNotes = new Set<string | null>();

    const currentSheet = () => client.getQueryData<CharacterSheet>(queryKey);
    /** The sheet's hit points as text, to compare. */
    const currentHitPoints = () => hashKey([currentSheet()?.hit_points]);

    function update(changes: Partial<CharacterWriterState>) {
        state = {
            ...state,
            ...changes,
            // A later change to the same target wins. fromEntries loses which body goes with which.
            saving: Object.fromEntries(
                queue.map(({ target, body }) => [target, body]),
            ) as CharacterWriterState['saving'],
        };
        listeners.forEach((listener) => listener());
    }

    /** Adds a change to the queue, unless one that's already there covers it. */
    function enqueue<Path extends WritePath>(path: Path, body: SheetWrites[Path]) {
        // By path, so that spending 5 gold, then silver, then 5 gold again still spends all three.
        const previous = queue.findLast((change) => change.path === path);
        if (previous && sameApartFromVersion(previous.body, body)) return previous.done;

        const target = targetOf(path, body);
        const latest = queue.findLast((change) => change.target === target);

        // The screen counts on from the value being saved, so the new one depends on that one's
        // version too. On a newer sheet it would undo what another device did in between.
        if (latest && countsOn(target)) {
            body = { ...body, lock_version: latest.body.lock_version };
        }
        if (latest && latest !== queue[0] && replacesValue(target)) {
            latest.body = body;
            update({});
            return latest.done;
        }

        let finish: Change['finish'] = () => {};
        const done = new Promise<CharacterSheet | null>((resolve) => {
            finish = resolve;
        });
        queue.push({ path, target, body, done, finish });
        update({ failures: without(state.failures, target) });
        if (queue.length === 1) void saveAll();
        return done;
    }

    async function saveAll() {
        while (queue.length > 0) {
            const change = queue[0];
            if (!refreshDue) listedHitPoints = currentHitPoints();

            const failure = change.path === 'notes' ? await saveNote() : await saveChange(change);
            // Hit points are the only part of the lists that play changes. Lists off screen are
            // fetched too, or going back to a search would show the old ones first.
            if (!refreshDue && listedHitPoints !== currentHitPoints()) {
                void client.invalidateQueries({
                    queryKey: CHARACTER_LISTS_KEY,
                    refetchType: 'all',
                });
            }

            queue.shift();
            const { path, target, body } = change;
            if (!failure) lastSaved.set(path, hashKey([body]));
            let { failures } = state;
            if (failure) failures = { ...failures, [target]: { ...failure, body } };
            // A count that was refused no longer matters once a later one is saved.
            else if (replacesValue(target)) failures = without(failures, target);
            update({ failures });
            change.finish(failure ? null : (currentSheet() ?? null));
        }
    }

    async function saveChange({ path, body }: Change): Promise<Outcome | null> {
        const unreachable = await refreshIfDue();
        if (unreachable) return unreachable;

        let version = body.lock_version;
        // A rest is confirmed against its preview, which even our own changes make out of date.
        while (path !== 'rest' && ownVersions.has(version)) version = ownVersions.get(version)!;
        if (version !== currentSheet()!.lock_version) return { reason: 'stale', error: null };

        return send(path, { ...body, lock_version: version });
    }

    /**
     * Saves the draft over the last note acknowledged. It's sent again when another change got in
     * first, but not over a note from somewhere else.
     */
    async function saveNote(): Promise<Outcome | null> {
        while (true) {
            const unreachable = await refreshIfDue();
            if (unreachable) return unreachable;

            // An ordinary refresh may have brought another note since the last look.
            compareNotes();
            const { draft, conflict } = state.notes;
            // The player may also have dropped the draft while this waited.
            if (draft === null || conflict) return null;

            const text = draft || null;
            const { lock_version } = currentSheet()!;
            queue[0].body = { lock_version, notes: text };
            const failure = await send('notes', queue[0].body);
            const { notes: saved, lock_version: newest } = currentSheet()!;
            if (!failure || (failure.reason === 'unconfirmed' && saved === text)) {
                acknowledge(text);
                return null;
            }

            // The refresh may have settled it, by finding the latest draft saved or another note.
            if (state.notes.draft === null || state.notes.conflict) return null;
            if (failure.reason !== 'stale' || newest === lock_version) return failure;
        }
    }

    /**
     * Takes out the note saves still waiting their turn, once they have nothing to save. Left in, one
     * would show as being saved, then send whatever the player had typed by its turn.
     */
    function dropWaitingNotes() {
        // The first change is already being saved, and takes itself out.
        const waiting = queue.slice(1).filter(({ path }) => path === 'notes');
        for (const change of waiting) {
            queue.splice(queue.indexOf(change), 1);
            change.finish(null);
        }
    }

    /** Drops a draft that the sheet already has, or asks the player about someone else's note. */
    function compareNotes() {
        const { draft, conflict } = state.notes;
        if (draft === null || conflict) return;

        const { notes: saved } = currentSheet()!;
        if (saved === (draft || null)) acknowledge(saved);
        else if (!ownNotes.has(saved)) {
            dropWaitingNotes();
            update({
                notes: { ...state.notes, conflict: { saved } },
                failures: without(state.failures, 'notes'),
            });
        }
    }

    /** Records that Rails has this text, and drops the draft unless the player has typed since. */
    function acknowledge(text: string | null) {
        ownNotes = new Set([text]);
        if ((state.notes.draft || null) !== text) return;

        dropWaitingNotes();
        update({
            notes: { draft: null, saved: true, conflict: null },
            failures: without(state.failures, 'notes'),
        });
    }

    /** Sends one change. Unless Rails refused it, a failure also fetches the sheet. */
    async function send<Path extends WritePath>(
        path: Path,
        body: SheetWrites[Path],
    ): Promise<Outcome | null> {
        try {
            const sheet = await withTimeLimit((signal) => sendSheetWrite(id, path, body, signal));
            // One save adds one. Any more means that another device's change is in the reply too, which
            // the player hasn't seen, so a change made before it has to be reported as stale.
            if (sheet.lock_version === body.lock_version + 1) {
                ownVersions.set(body.lock_version, sheet.lock_version);
            }
            client.setQueryData(queryKey, sheet);
            return null;
        } catch (caught) {
            const error = caught as Error;
            const stale = error instanceof ApiError && error.status === 409;
            // Without its settings the app sends nothing. A 5xx says nothing about what was saved.
            const refused =
                error instanceof MissingConfigError ||
                (error instanceof ApiError && error.status < 500 && !stale);
            if (refused) return { reason: 'refused', error };
            if ('notes' in body && !stale) ownNotes.add(body.notes);

            refreshDue = true;
            if (await refreshIfDue()) return { reason: 'unreachable', error };
            return { reason: stale ? 'stale' : 'unconfirmed', error };
        }
    }

    /** Fetches the sheet if it's due, or if the cache has dropped it since the screen closed. */
    async function refreshIfDue(): Promise<Outcome | null> {
        if (!refreshDue && currentSheet()) return null;

        try {
            // Not through the query, which could answer with a read that began before the change.
            const sheet = await withTimeLimit((signal) => fetchCharacterSheet(id, signal));
            client.setQueryData(queryKey, sheet);
            refreshDue = false;
            compareNotes();
            return null;
        } catch (error) {
            return { reason: 'unreachable', error: error as Error };
        }
    }

    /** Saves the draft, if there is one and no choice is waiting. */
    function saveNotes() {
        const { draft, conflict } = state.notes;
        if (draft === null || conflict) return;

        // `saveNote` looks up the version and the latest text when its turn comes.
        const lock_version = currentSheet()?.lock_version ?? 0;
        void enqueue('notes', { lock_version, notes: draft || null });
    }

    return {
        /** The same object until something changes, as `useSyncExternalStore` needs. */
        getState: () => state,

        /** Calls `listener` after every change to the state. Returns what stops it. */
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },

        /**
         * Saves a change once those before it are done. Repeating the latest one changes nothing, even
         * just after it's saved, until the screen shows the new sheet. A counter's new value replaces
         * one that's still waiting.
         *
         * @param path - Which request to send, such as `money` or `resources/12`.
         * @param body - The change, with the version of the sheet on screen, or of the rest's preview.
         * @returns The sheet once it's saved, or null if it wasn't, which `failures` then explains.
         */
        submit<Path extends Exclude<WritePath, 'notes'>>(path: Path, body: SheetWrites[Path]) {
            const waiting = queue.some((change) => change.path === path);
            // The same change on the same version is a second tap on a button not yet redrawn.
            if (!waiting && lastSaved.get(path) === hashKey([body])) {
                return Promise.resolve(currentSheet() ?? null);
            }
            return enqueue(path, body);
        },

        /** Forgets the failure of changes to one target, such as when the player closes its pad. */
        dismissFailure(target: WriteTarget) {
            update({ failures: without(state.failures, target) });
        },

        /** Keeps the note as typed, without saving it. */
        editNotes(text: string) {
            if (state.notes.draft === null) {
                ownNotes = new Set([currentSheet()?.notes ?? null]);
            }
            update({ notes: { ...state.notes, draft: text, saved: false } });
        },

        saveNotes,

        /** Settles a conflict by dropping the draft. */
        keepSavedNote() {
            dropWaitingNotes();
            update({ notes: { draft: null, saved: false, conflict: null } });
        },

        /** Settles a conflict by saving the draft over the note the player was shown. */
        overwriteSavedNote() {
            if (!state.notes.conflict) return;

            ownNotes = new Set([state.notes.conflict.saved]);
            update({ notes: { ...state.notes, conflict: null } });
            saveNotes();
        },
    };
}

/** What a change is to, which decides what it shows beside and which changes it follows on from. */
function targetOf<Path extends WritePath>(path: Path, body: SheetWrites[Path]): WriteTarget {
    if (path === 'money') return `money/${(body as MoneyWrite).coin}`;
    if (path !== 'status') return path as Exclude<WritePath, 'money' | 'status'>;

    const change = body as StatusWrite;
    switch (change.kind) {
        case 'set_inspiration':
            return 'status/inspiration';
        case 'set_exhaustion':
            return 'status/exhaustion';
        case 'add_condition':
            return `status/conditions/${change.key}`;
        case 'add_custom_condition':
            return 'status/custom_condition';
        default:
            return `status/effects/${change.effect_id}`;
    }
}

/** Whether a change gives the new value itself, so that a later one makes it pointless. */
function replacesValue(target: WriteTarget): boolean {
    return target === 'notes' || target.startsWith('resources/');
}

/** Whether the screen works out a new value from the last one: a count, a note or exhaustion. */
function countsOn(target: WriteTarget): boolean {
    return replacesValue(target) || target === 'status/exhaustion';
}

/** The failures without the one for `target`. */
function without(failures: CharacterWriterState['failures'], target: WriteTarget) {
    const { [target]: _dismissed, ...rest } = failures;
    return rest;
}

/** Makes a request and aborts it if it takes longer than `REPLY_LIMIT_MS`. */
async function withTimeLimit<T>(request: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REPLY_LIMIT_MS);
    try {
        return await request(controller.signal);
    } finally {
        clearTimeout(timer);
    }
}
