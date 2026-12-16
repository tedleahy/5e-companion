const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Metro only bundles files under folders it watches, and fixture mode imports the golden fixtures.
config.watchFolders.push(path.resolve(__dirname, '../contracts'));

module.exports = config;
