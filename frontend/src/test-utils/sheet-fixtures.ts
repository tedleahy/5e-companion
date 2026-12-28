import type { CharacterSheet } from '@/api/character-sheet';
import type { RestPreview, WriteRefusal } from '@/api/character-sheet-writes';

import alarra from '../../../contracts/character-sheet/alarra.json';
import brenna from '../../../contracts/character-sheet/brenna.json';
import thorn from '../../../contracts/character-sheet/thorn.json';
import vesper from '../../../contracts/character-sheet/vesper.json';
import hitPoints from '../../../contracts/character-sheet/writes/hit-points.json';
import money from '../../../contracts/character-sheet/writes/money.json';
import notes from '../../../contracts/character-sheet/writes/notes.json';
import resources from '../../../contracts/character-sheet/writes/resources.json';
import rest from '../../../contracts/character-sheet/writes/rest.json';
import status from '../../../contracts/character-sheet/writes/status.json';

/** The golden fixtures, which the API's own tests also use. */
const fixtures = { alarra, brenna, thorn, vesper };

export type SheetFixtureName = keyof typeof fixtures;

/**
 * Loads a golden fixture as the API would send it. Each call returns a copy, so a test can change
 * its sheet without changing another test's.
 */
export function loadSheetFixture(name: SheetFixtureName): CharacterSheet {
    // Importing JSON widens a value such as 'str' to string, so the type has to be asserted here.
    // scripts/sheet-contract.test.js checks that the files really match it.
    return structuredClone(fixtures[name]) as CharacterSheet;
}

/** The same character without a way to cast or a spell, so without a Spells section. */
export function withoutSpells(sheet: CharacterSheet): CharacterSheet {
    return { ...sheet, spellcasting: [], spells: [] };
}

/** The shared examples of each write, which the API's own tests also use. */
const writes = { 'hit-points': hitPoints, money, notes, resources, rest, status };

/** What an example changes on a sheet. `applyChanges` says how to read it. */
export type SheetChanges = { [field: string]: unknown };

/** One shared example. `contracts/character-sheet/README.md` describes the files. */
export type WriteExample = {
    name: string;
    request: { method: string; path: string; body: { lock_version: number } };
    /** The reply. `body` is null when the write succeeds, because the reply is then `after`. */
    response: { status: number; body: WriteRefusal | null };
    /** What previewing the same rest answers. Null for other writes, and when it's refused too. */
    preview: RestPreview | null;
    /** The sheet the request starts from. */
    before: CharacterSheet;
    /** The sheet a successful write answers with, or null for a refusal. */
    after: CharacterSheet | null;
};

/** Loads one file of examples with their sheets worked out. Each call returns fresh copies. */
export function loadWriteExamples(file: keyof typeof writes): WriteExample[] {
    const examples = structuredClone(writes[file]) as StoredExample[];
    return examples.map(({ name, sheet, given, request, response, preview = null }) => {
        const before = applyChanges(loadSheetFixture(sheet), given);
        const { status, body = null, changes, version_delta: delta = 0 } = response;
        const after = changes ? applyChanges(before, changes) : null;
        if (after) after.lock_version += delta;

        return { name, request, response: { status, body }, preview, before, after };
    });
}

/** An example as its file has it. */
type StoredExample = Pick<WriteExample, 'name' | 'request'> & {
    sheet: SheetFixtureName;
    given: SheetChanges;
    response: {
        status: number;
        version_delta?: number;
        changes?: SheetChanges;
        body?: WriteRefusal;
    };
    preview?: RestPreview | null;
};

/**
 * Returns a copy of a sheet with an example's changes made. An object changes only the fields it
 * names. For a list, it changes the rows with those ids, or removes the ones given as null. Anything
 * else replaces what's there.
 */
export function applyChanges(sheet: CharacterSheet, changes: SheetChanges): CharacterSheet {
    return merge(structuredClone(sheet), changes) as CharacterSheet;
}

function merge(value: unknown, change: unknown): unknown {
    if (!isObject(value) || !isObject(change) || Array.isArray(change)) return change;

    if (Array.isArray(value)) {
        const ids = value.map(({ id, name }) => id ?? name);
        refuseUnknown(change, ids);
        return value
            .map((row, index) => (ids[index] in change ? merge(row, change[ids[index]]) : row))
            .filter((row) => row !== null);
    }

    refuseUnknown(change, Object.keys(value));
    const merged = Object.entries(change).map(([key, child]) => [key, merge(value[key], child)]);
    return { ...value, ...Object.fromEntries(merged) };
}

/** Throws when an example names a row or field the sheet doesn't have. */
function refuseUnknown(change: Record<string, unknown>, known: string[]) {
    const unknown = Object.keys(change).filter((key) => !known.includes(key));
    if (unknown.length > 0) throw new Error(`Not on the sheet: ${unknown.join(', ')}`);
}

/** True for an object or a list. */
function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
