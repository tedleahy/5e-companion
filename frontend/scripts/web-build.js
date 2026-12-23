const { execFile } = require('node:child_process');
const { once } = require('node:events');
const { createReadStream, mkdtempSync, rmSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

/**
 * Serves one temporary web export, then removes it even if a browser check fails.
 * @param options.dev - Keep development routes and point API requests at the test server for interception.
 * @param check - Runs the checks with the local origin while the server is listening.
 */
async function withWebBuild({ dev }, check) {
    const directory = mkdtempSync(path.join(tmpdir(), 'web-build-'));
    const server = createServer((request, response) => serve(directory, request, response));
    // Ctrl-C reaches the build and Chromium too. Their stopping is what ends this run, through its
    // cleanup.
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {});

    try {
        // Metro puts the API's address in the build, so the port has to be known first.
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const origin = `http://127.0.0.1:${server.address().port}`;

        await build(directory, dev ? origin : null);
        await check(origin);
    } finally {
        server.close();
        rmSync(directory, { recursive: true, force: true });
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

/** Builds the app into `directory`, using the environment's API settings when `origin` is null. Prints the output if it fails. */
async function build(directory, origin) {
    // --dev keeps the component library, and --clear drops the last build's API address, which
    // Metro caches.
    const args = ['expo', 'export', '-p', 'web', '--clear', '--output-dir', directory];
    if (origin) args.push('--dev');
    try {
        await promisify(execFile)('npx', args, {
            env: origin
                ? {
                      ...process.env,
                      EXPO_PUBLIC_API_URL: origin,
                      EXPO_PUBLIC_API_TOKEN: 'check-a11y',
                  }
                : process.env,
        });
    } catch (error) {
        console.error(`${error.stdout}${error.stderr}`);
        throw error;
    }
}

module.exports = { withWebBuild };
