const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

// An export with --clear must not remove another worktree's transform cache.
process.env.EXPO_METRO_CACHE_OUTPUT_DIR ??= path.join(__dirname, 'node_modules', '.cache', 'metro');

const config = getDefaultConfig(__dirname);

// Metro only bundles files under folders it watches, and fixture mode imports the golden fixtures.
config.watchFolders.push(path.resolve(__dirname, '../contracts'));

// Metro caches each file with its settings built in, so key the cache on every EXPO_PUBLIC_*
// setting. Builds with different API addresses or fixture modes never reuse each other's modules,
// and repeat builds with the same settings can reuse the cache without --clear.
const publicEnv = Object.entries(process.env)
    .filter(([name]) => name.startsWith('EXPO_PUBLIC_'))
    .sort(([a], [b]) => a.localeCompare(b));
config.cacheVersion = `${config.cacheVersion}:${JSON.stringify(publicEnv)}`;

module.exports = config;
