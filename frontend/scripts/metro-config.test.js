const { execFileSync } = require('node:child_process');
const path = require('node:path');

/** The version Metro caches files under, with `EXPO_PUBLIC_FIXTURES` set to `fixtures` or unset. */
function cacheVersion(fixtures) {
    const env = { ...process.env, EXPO_PUBLIC_FIXTURES: fixtures };
    if (!fixtures) delete env.EXPO_PUBLIC_FIXTURES;
    // In its own process, because Jest can't load Metro.
    const script = "console.log(require('./metro.config').cacheVersion)";
    return execFileSync(process.execPath, ['-e', script], {
        cwd: path.resolve(__dirname, '..'),
        env,
        encoding: 'utf8',
    });
}

test('a build without fixture mode reuses nothing cached by a build with it', () => {
    expect(cacheVersion()).not.toBe(cacheVersion('true'));
}, 30_000);
