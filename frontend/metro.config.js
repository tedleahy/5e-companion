const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

// An export with --clear must not remove another worktree's transform cache.
process.env.EXPO_METRO_CACHE_OUTPUT_DIR ??= path.join(__dirname, 'node_modules', '.cache', 'metro');

const config = getDefaultConfig(__dirname);

// Metro only bundles files under folders it watches, and fixture mode imports the golden fixtures.
config.watchFolders.push(path.resolve(__dirname, '../contracts'));

// Metro caches each file with its settings built in, so without this a build could keep the last
// one's fixture mode.
config.cacheVersion += process.env.EXPO_PUBLIC_FIXTURES;

module.exports = config;
