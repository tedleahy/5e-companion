const { execFile } = require('node:child_process');
const { once } = require('node:events');
const { createReadStream, mkdtempSync, rmSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

/**
 * Fixed loopback API origin baked into development browser-check builds. Chromium's Fetch
 * interception answers every `/api/*` request to this origin before it touches the network, so
 * using a constant address lets one build be shared across checks and lets Metro reuse its cache.
 */
const DEV_API_ORIGIN = 'http://127.0.0.1:39999';

/**
 * Serves one web export, building into a temporary directory unless `dev` is true and
 * `WEB_BUILD_DIR` points to an already-built export. Removes temporary builds even on failure.
 *
 * @param options.dev - Keep development routes and point API requests at `DEV_API_ORIGIN` for
 *   interception.
 * @param check - Runs the checks with `(origin, apiOrigin)` while the server is listening.
 *   `apiOrigin` is `DEV_API_ORIGIN` for dev builds and `null` for release builds.
 */
async function withWebBuild({ dev }, check) {
    const shared = dev ? process.env.WEB_BUILD_DIR : null;
    if (shared && !statSync(path.join(shared, 'index.html'), { throwIfNoEntry: false })?.isFile()) {
        throw new Error(`WEB_BUILD_DIR does not contain a web build: ${shared}`);
    }
    const directory = shared || mkdtempSync(path.join(tmpdir(), 'web-build-'));
    const server = createServer((request, response) => serve(directory, request, response));
    // Ctrl-C reaches the build and Chromium too. Their stopping is what ends this run, through its
    // cleanup.
    const ignoreSignal = () => {};
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, ignoreSignal);

    try {
        if (!shared) await buildWeb(directory, { dev });
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const origin = `http://127.0.0.1:${server.address().port}`;

        await check(origin, dev ? DEV_API_ORIGIN : null);
    } finally {
        for (const signal of ['SIGINT', 'SIGTERM']) process.off(signal, ignoreSignal);
        server.close();
        server.closeAllConnections?.();
        if (!shared) rmSync(directory, { recursive: true, force: true });
    }
}

/** Sends the file a request asks for, or `index.html`, since the build is a single page app. */
function serve(directory, request, response) {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    const file = path.join(directory, decodeURIComponent(pathname));
    if (statSync(file, { throwIfNoEntry: false })?.isFile()) {
        // Each route loads as its own script, and Expo's loader crashes on one with no content type.
        if (file.endsWith('.js')) response.setHeader('Content-Type', 'text/javascript');
        createReadStream(file).pipe(response);
    } else {
        response.setHeader('Content-Type', 'text/html');
        createReadStream(path.join(directory, 'index.html')).pipe(response);
    }
}

/**
 * Exports the web app into `directory`. Dev builds include the component library and use
 * `DEV_API_ORIGIN`; release builds keep the caller's environment. `metro.config.js` keys the
 * transform cache on every `EXPO_PUBLIC_*` variable, so `--clear` is not needed.
 *
 * @param directory - Output folder for `expo export`.
 * @param options.dev - Whether to build in development mode for browser checks.
 */
async function buildWeb(directory, { dev }) {
    const args = ['expo', 'export', '-p', 'web', '--output-dir', directory];
    if (dev) args.push('--dev');
    try {
        await promisify(execFile)('npx', args, {
            env: dev
                ? {
                      ...process.env,
                      EXPO_PUBLIC_API_URL: DEV_API_ORIGIN,
                      EXPO_PUBLIC_API_TOKEN: 'check-a11y',
                  }
                : process.env,
        });
    } catch (error) {
        console.error(`${error.stdout}${error.stderr}`);
        throw error;
    }
}

if (require.main === module) {
    const [directory] = process.argv.slice(2);
    if (!directory) {
        console.error('Usage: node scripts/web-build.js <output-dir>');
        process.exitCode = 1;
    } else {
        buildWeb(directory, { dev: true }).catch((error) => {
            console.error(error.message);
            process.exitCode = 1;
        });
    }
}

module.exports = { DEV_API_ORIGIN, buildWeb, withWebBuild };
