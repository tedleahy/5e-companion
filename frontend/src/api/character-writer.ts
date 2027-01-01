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
     * - `stale`: the sheet had changed, and is now the newer one. That doesn't prove the change wasn't
     *   made. When a connection drops, a browser can send a change again by itself, and Rails answers
     *   the second one so after saving the first.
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
    /**
     * For a counter, its last saved count before the taps that led to `body`, which tells a use spent
     * from one restored. The sheet can have another count by now. Undefined for anything else.
     */
    from?: number;
    /**
     * For a counter, whether one of the taps that led to `body` was sent and may have been saved. It's
     * false when they never left the app, or Rails refused them. For hit points, whether this change or
     * an earlier one still in doubt was. For status, whether this change was, on this try or an earlier
     * one. For a rest, false once another change is saved from the version it was sent for, which
     * proves that it never was. Undefined for anything else.
     */
    mayBeSaved?: boolean;
    /**
     * For hit points and status, the saved sheet from before whatever `mayBeSaved` is about, or from
     * before the changes that led to `body`. It tells what became of them. Undefined for anything else.
     */
    before?: CharacterSheet;
    /**
     * For hit points and status, the changes that `mayBeSaved` is about, oldest first. `body` isn't one
     * of them when it was never sent. Empty when nothing is in doubt. Undefined for anything else.
     */
    lost?: SheetWrites[WritePath][];
    /** What made the change, as given to `submit`. */
    source?: string;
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
        /**
         * The note last saved from here, once Rails has everything typed. Null again as soon as typing
         * resumes. Show Saved only while the sheet still has this text, because a refresh can bring
         * another device's note at any time.
         */
        saved: { text: string | null } | null;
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
    source?: string;
    /** The reply to it, once it's saved. */
    reply: CharacterSheet | null;
    /** Resolves to the reply, or to null if it wasn't saved. */
    done: Promise<CharacterSheet | null>;
    finish: (sheet: CharacterSheet | null) => void;
};

/** A failure before it's matched with its change. */
type Outcome = Omit<WriteFailure, 'body' | 'from' | 'mayBeSaved' | 'before' | 'lost' | 'source'>;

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
        notes: { draft: null, saved: null, conflict: null },
    };

    /** The change being saved, then those waiting. */
    const queue: Change[] = [];
    /** The version that each of our own saves replaced, with the one it led to. */
    const ownVersions = new Map<number, number>();
    /** The last change saved on each path, with the reply to it, to know a repeat of it. */
    const lastSaved = new Map<WritePath, { body: SheetWrites[WritePath]; reply: CharacterSheet }>();
    /** True when the sheet may be out of date and couldn't be fetched. */
    let refreshDue = false;
    /** The hit points the lists were last known to show. */
    let listedHitPoints: string;
    /**
     * What the saved note can be without a conflict: the one the draft grew from, or was chosen to
     * overwrite, and any text sent since whose reply was lost, because that can still turn up.
     */
    let ownNotes = new Set<string | null>();
    /** The saved sheet that the latest changes to each target started from. */
    const startingSheets = new Map<WriteTarget, CharacterSheet | undefined>();
    /** The count last sent for each counter that may have been saved, though the app wasn't told so. */
    const lostCounts = new Map<WritePath, number>();
    /** The same for hit points and status: the changes, and the saved sheet from before the first. */
    const lostChanges = new Map<
        WriteTarget,
        { lost: SheetWrites[WritePath][]; before?: CharacterSheet }
    >();

    const currentSheet = () => client.getQueryData<CharacterSheet>(queryKey);
    /** The sheet's hit points as text, to compare. */
    const currentHitPoints = () => hashKey([currentSheet()?.hit_points]);
    /** The uses left on the sheet of the counter at a path, or undefined for any other path. */
    const currentCount = (path: WritePath, sheet = currentSheet()) =>
        sheet?.resources.find(({ id: resource }) => path === `resources/${resource}`)?.current;
    /** The lost changes that leave this one in doubt as well, if there are any. */
    const lostBehind = (target: WriteTarget, body: SheetWrites[WritePath]) => {
        const earlier = lostChanges.get(target);
        if (!earlier) return undefined;
        // Hit points add up. A change to status gives the new value, so only the same one matters.
        return target === 'hit_points' || includesChange(earlier.lost, body) ? earlier : undefined;
    };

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
    function enqueue<Path extends WritePath>(path: Path, body: SheetWrites[Path], source?: string) {
        // By path, so that spending 5 gold, then silver, then 5 gold again still spends all three.
        const previous = queue.findLast((change) => change.path === path);
        if (previous && sameApartFromVersion(previous.body, body)) return previous.done;

        const target = targetOf(path, body);
        const latest = queue.findLast((change) => change.target === target);
        if (!latest) {
            startingSheets.set(target, currentSheet());
            // The sheet has been fetched since, so the player counts on from what became of it.
            if (!refreshDue) lostCounts.delete(path);
        }

        // The screen counts on from the value being saved, so the new one depends on that one's
        // version too. On a newer sheet it would undo what another device did in between.
        if (latest && countsOn(target)) {
            body = { ...body, lock_version: latest.body.lock_version };
        }
        if (latest && latest !== queue[0] && replacesValue(target)) {
            latest.body = body;
            latest.source = source;
            update({});
            return latest.done;
        }

        let finish: Change['finish'] = () => {};
        const done = new Promise<CharacterSheet | null>((resolve) => {
            finish = resolve;
        });
        queue.push({ path, target, body, source, reply: null, done, finish });
        update({ failures: without(state.failures, target) });
        if (queue.length === 1) void saveAll();
        return done;
    }

    async function saveAll() {
        while (queue.length > 0) {
            const change = queue[0];
            if (!refreshDue) listedHitPoints = currentHitPoints();

            let failure = change.path === 'notes' ? await saveNote() : await saveChange(change);
            if (failure && foundSaved(change.path, change.body)) {
                failure = null;
                change.reply = currentSheet()!;
            }
            // Hit points are the only part of the lists that play changes. Lists off screen are
            // fetched too, or going back to a search would show the old ones first.
            if (!refreshDue && listedHitPoints !== currentHitPoints()) {
                void client.invalidateQueries({
                    queryKey: CHARACTER_LISTS_KEY,
                    refetchType: 'all',
                });
            }

            queue.shift();
            const { path, target, body, source } = change;
            let { failures } = state;
            if (failure) {
                const start = startingSheets.get(target);
                // Only a change made on the newest sheet is sent, so the lost one hadn't changed it.
                if (failure.reason === 'refused') lostChanges.delete(target);
                const earlier = lostBehind(target, body);
                const doubt =
                    'current' in body
                        ? {
                              from: start && currentCount(path, start),
                              mayBeSaved: lostCounts.has(path),
                          }
                        : path === 'hit_points' || path === 'status'
                          ? {
                                before: earlier?.before ?? start,
                                mayBeSaved: earlier !== undefined,
                                lost: earlier?.lost ?? [],
                            }
                          : {};
                failures = { ...failures, [target]: { ...failure, ...doubt, body, source } };
            } else {
                startingSheets.set(target, currentSheet());
                lostCounts.delete(path);
                lostChanges.delete(target);
                const earlier = failures[target];
                // A value that was refused no longer matters once a later one is saved.
                if (isSettledBySave(target)) failures = without(failures, target);
                // Nor can an earlier change have been, or this one would have met a newer sheet.
                else if (earlier?.mayBeSaved) {
                    failures = {
                        ...failures,
                        [target]: { ...earlier, mayBeSaved: false, lost: [] },
                    };
                }
            }
            update({ failures });
            change.finish(change.reply);
        }
    }

    /**
     * Whether the sheet has the count a change asked for, when that change may have been saved. It was
     * then, and making it again would spend twice.
     */
    function foundSaved(path: WritePath, body: SheetWrites[WritePath]): boolean {
        if (!('current' in body)) return false;
        return body.current === lostCounts.get(path) && body.current === currentCount(path);
    }

    // An ordinary refresh can find such a change saved too.
    client.getQueryCache().subscribe(() => {
        for (const path of lostCounts.keys()) {
            const target = path as `resources/${string}`;
            const failure = state.failures[target];
            if (failure && foundSaved(path, failure.body)) {
                update({ failures: without(state.failures, target) });
            }
        }
    });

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
                ownNotes = new Set([text]);
                // Not simply saved. A refresh may already have brought a note that replaced it.
                compareNotes();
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
        if (saved === (draft || null)) {
            dropWaitingNotes();
            update({
                notes: { draft: null, saved: { text: saved }, conflict: null },
                failures: without(state.failures, 'notes'),
            });
        } else if (!ownNotes.has(saved)) {
            dropWaitingNotes();
            update({
                notes: { ...state.notes, conflict: { saved } },
                failures: without(state.failures, 'notes'),
            });
        }
    }

    /** Sends one change. Unless Rails refused it, a failure also fetches the sheet. */
    async function send<Path extends WritePath>(
        path: Path,
        body: SheetWrites[Path],
    ): Promise<Outcome | null> {
        try {
            const sheet = await withTimeLimit((signal) => sendSheetWrite(id, path, body, signal));
            // A save that changed nothing leaves the version alone, and does no harm if it's repeated.
            if (sheet.lock_version > body.lock_version) {
                ownVersions.set(body.lock_version, sheet.lock_version);
                lastSaved.set(path, { body, reply: sheet });
                const { rest } = state.failures;
                if (rest?.body.lock_version === body.lock_version) {
                    const failures = { ...state.failures, rest: { ...rest, mayBeSaved: false } };
                    update({ failures });
                }
            }
            // Not the cached sheet, which could already have another device's later change in it.
            queue[0].reply = sheet;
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
            // Even when it's stale. See `WriteFailure`.
            if ('current' in body) lostCounts.set(path, body.current);
            if (path === 'hit_points' || path === 'status') {
                const { target } = queue[0];
                const earlier = lostBehind(target, body);
                const lost = earlier?.lost ?? [];
                lostChanges.set(target, {
                    lost: includesChange(lost, body) ? lost : [...lost, body],
                    before: earlier?.before ?? startingSheets.get(target),
                });
            }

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
         * @param source - What made the change, if a failure has to say so.
         * @returns The sheet as this change left it, or null if it wasn't saved, which `failures` then
         *   explains. The sheet on screen can already be newer.
         */
        submit<Path extends Exclude<WritePath, 'notes'>>(
            path: Path,
            body: SheetWrites[Path],
            source?: string,
        ) {
            const waiting = queue.some((change) => change.path === path);
            const last = lastSaved.get(path);
            // From a screen that doesn't show the change yet, it's a second tap on the same button.
            const repeated =
                last &&
                body.lock_version < last.reply.lock_version &&
                sameApartFromVersion(last.body, body);
            if (!waiting && repeated) return Promise.resolve(last.reply);
            return enqueue(path, body, source);
        },

        /**
         * Forgets the failure of changes to one target, such as when the player closes its pad. For a
         * counter, hit points or status, a later change then starts without the doubt over whether an
         * earlier one was saved.
         */
        dismissFailure(target: WriteTarget) {
            // One still waiting was made on top of the doubtful one, so the doubt is about it too.
            const waiting = queue.some((change) => change.target === target);
            if (!waiting) {
                // A counter's target is its path.
                lostCounts.delete(target as WritePath);
                lostChanges.delete(target);
            }
            update({ failures: without(state.failures, target) });
        },

        /** Keeps the note as typed, without saving it. */
        editNotes(text: string) {
            if (state.notes.draft === null) {
                ownNotes = new Set([currentSheet()?.notes ?? null]);
            }
            update({ notes: { ...state.notes, draft: text, saved: null } });
        },

        saveNotes,

        /** Settles a conflict by dropping the draft. */
        keepSavedNote() {
            dropWaitingNotes();
            update({ notes: { draft: null, saved: null, conflict: null } });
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

/** Whether a list of changes has this one, whatever their versions. */
function includesChange(changes: SheetWrites[WritePath][], change: SheetWrites[WritePath]) {
    return changes.some((one) => sameApartFromVersion(one, change));
}

/** Whether saving a later change makes an earlier one that failed pointless. */
function isSettledBySave(target: WriteTarget): boolean {
    // Each custom condition is another one, and the failure keeps the name that was typed.
    return (
        replacesValue(target) ||
        (target.startsWith('status/') && target !== 'status/custom_condition')
    );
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
