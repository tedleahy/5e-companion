import type { CharacterSheet } from '@/api/character-sheet';

import { applyChanges, loadSheetFixture, loadWriteExamples } from './sheet-fixtures';

test.each([
    ['alarra', 'Alarra Vane'],
    ['brenna', 'Brenna Duskhollow'],
    ['thorn', 'Thorn Grimsby'],
    ['vesper', 'Vesper Quill'],
] as const)('loads %s, as a fresh copy each time', (name, fullName) => {
    const changed = loadSheetFixture(name);
    changed.name = 'Someone else';
    changed.resources.length = 0;

    const fresh = loadSheetFixture(name);
    expect(fresh.name).toBe(fullName);

    expect(fresh.resources).not.toHaveLength(0);
});

describe('applyChanges', () => {
    const brenna = loadSheetFixture('brenna');

    it('changes one row of a list by id, one field of an object, and nothing else', () => {
        const changed = applyChanges(brenna, {
            resources: { 'brenna-res-pact': { current: 0 } },
            hit_points: { current: 29 },
        });

        const expected = loadSheetFixture('brenna');
        expected.resources[0].current = 0;
        expected.hit_points.current = 29;
        expect(changed).toEqual(expected);

        expect(brenna).toEqual(loadSheetFixture('brenna'));
    });

    it('removes a row given as null, and replaces a list given as a list', () => {
        const changed = applyChanges(brenna, {
            actions: { 'brenna-act-hex': null },
            languages: [],
        });

        expect(changed.actions).toEqual(brenna.actions.filter(({ id }) => id !== 'brenna-act-hex'));

        expect(changed.languages).toEqual([]);
    });

    it('refuses a row or field the sheet lacks, so a typo in an example fails', () => {
        expect(() => applyChanges(brenna, { resources: { 'brenna-res-typo': {} } })).toThrow(
            'brenna-res-typo',
        );

        expect(() => applyChanges(brenna, { hit_points: { lost: 1 } })).toThrow('lost');
    });
});

describe('write examples', () => {
    const rests = loadWriteExamples('rest');
    const examples = [
        ...loadWriteExamples('notes'),
        ...loadWriteExamples('resources'),
        ...loadWriteExamples('money'),
        ...loadWriteExamples('hit-points'),
        ...loadWriteExamples('status'),
        ...rests,
    ];

    it('advances the version once for a change, and not at all without one', () => {
        const deltas = examples.flatMap(({ name, before, after }) => {
            if (!after) return [];

            const { lock_version, ...rest } = after;
            const { lock_version: previous, ...start } = before;
            const changed = JSON.stringify(rest) !== JSON.stringify(start);
            return [{ name, delta: lock_version - previous, expected: changed ? 1 : 0 }];
        });

        expect(deltas.filter(({ delta, expected }) => delta !== expected)).toEqual([]);

        expect(new Set(deltas.map(({ delta }) => delta))).toEqual(new Set([0, 1]));
    });

    it('sends the version on the starting sheet, except to show a conflict', () => {
        const stale = examples.filter(
            ({ request, before }) => request.body.lock_version !== before.lock_version,
        );

        expect(stale.length).toBeGreaterThan(0);

        expect(stale.map(({ response }) => response.status)).toEqual(stale.map(() => 409));

        expect(examples.filter(({ response }) => response.status === 409)).toEqual(stale);
    });

    it.each(rests.filter(({ after }) => after).map((rest) => [rest.name, rest] as const))(
        'previews what confirming does: %s',
        (_name, { before, after, preview }) => {
            expect(preview?.needs).toEqual([]);

            expect(preview?.lock_version).toBe(before.lock_version);

            const rows = preview!.changes.map(({ kind, resource_id }) => ({ kind, resource_id }));
            const values = (sheet: CharacterSheet) =>
                rows.map((row) => restValue(sheet, row.kind, row.resource_id));
            expect(preview!.changes.map((row) => row.before)).toEqual(values(before));

            expect(preview!.changes.map((row) => row.after)).toEqual(values(after!));

            expect(preview!.ends.map(({ effect_id }) => effect_id)).toEqual(
                effectIds(before).filter((id) => !effectIds(after!).includes(id)),
            );
        },
    );

    it('previews a rest the same way before the player finishes choosing', () => {
        const unfinished = rests.filter(({ preview }) => preview && preview.needs.length > 0);
        expect(unfinished.flatMap(({ preview }) => preview!.needs)).toEqual([
            'hit_dice_rolls',
            'food_and_drink',
        ]);

        unfinished.forEach(({ before, preview }) => {
            const finished = rests.find(
                (rest) =>
                    rest.after &&
                    rest.preview?.length === preview!.length &&
                    JSON.stringify(rest.before) === JSON.stringify(before),
            );
            // Only the wording can differ, because an estimate has no roll to name.
            const rows = preview!.changes.map((row) => ({ ...row, detail: expect.any(String) }));
            expect(finished?.preview?.changes).toEqual(expect.arrayContaining(rows));
        });
    });
});

/** The number a preview row describes, read from a sheet. */
function restValue(sheet: CharacterSheet, kind: string, resourceId: string | null) {
    switch (kind) {
        case 'hit_points':
            return sheet.hit_points.current;
        case 'temporary_hit_points':
            return sheet.hit_points.temporary;
        case 'exhaustion':
            return sheet.exhaustion_level;
        case 'spell_slots':
            return sheet.resources
                .filter((resource) => resource.kind === 'spell_slots')
                .reduce((sum, { current }) => sum + current, 0);
        default:
            return sheet.resources.find(({ id }) => id === resourceId)?.current;
    }
}

/** Every effect a sheet shows, concentration first. */
function effectIds({ concentration, conditions }: CharacterSheet) {
    const anchor = concentration ? [concentration.effect_id] : [];
    return [...anchor, ...conditions.flatMap(({ effects = [] }) => effects.map(({ id }) => id))];
}
