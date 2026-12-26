const { execFileSync } = require('node:child_process');
const path = require('node:path');

/** The version Metro caches files under for the supplied environment overrides. */
function cacheVersion(overrides = {}) {
    const env = { ...process.env };
    for (const key of Object.keys(env)) {
        if (key.startsWith('EXPO_PUBLIC_')) delete env[key];
    }
    for (const [key, value] of Object.entries(overrides)) {
        if (value !== undefined) env[key] = value;
    }
    // In its own process, because Jest can't load Metro.
    const script = "console.log(require('./metro.config').cacheVersion)";
    return execFileSync(process.execPath, ['-e', script], {
        cwd: path.resolve(__dirname, '..'),
        env,
        encoding: 'utf8',
    });
}

test('a build without fixture mode reuses nothing cached by a build with it', () => {
    expect(cacheVersion()).not.toBe(cacheVersion({ EXPO_PUBLIC_FIXTURES: 'true' }));
}, 30_000);

test('builds with different API settings get distinct cache versions', () => {
    const first = cacheVersion({
        EXPO_PUBLIC_API_URL: 'http://127.0.0.1:3000',
        EXPO_PUBLIC_API_TOKEN: 'one',
    });
    const differentUrl = cacheVersion({
        EXPO_PUBLIC_API_URL: 'http://127.0.0.1:39999',
        EXPO_PUBLIC_API_TOKEN: 'one',
    });
    const differentToken = cacheVersion({
        EXPO_PUBLIC_API_URL: 'http://127.0.0.1:3000',
        EXPO_PUBLIC_API_TOKEN: 'two',
    });

    expect(first).not.toBe(differentUrl);

    expect(first).not.toBe(differentToken);
}, 30_000);
