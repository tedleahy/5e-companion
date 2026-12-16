import { loadSheetFixture } from './sheet-fixtures';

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
