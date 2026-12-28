/** @jest-environment node */

const { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const http = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');

const { DEV_API_ORIGIN, withWebBuild } = require('./web-build');

/** Fetches a local URL with `node:http` so Jest's `fetch` mock is bypassed. */
function get(url) {
    return new Promise((resolve, reject) => {
        http.get(url, (response) => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', (chunk) => {
                body += chunk;
            });
            response.on('end', () =>
                resolve({
                    status: response.statusCode,
                    contentType: response.headers['content-type'],
                    body,
                }),
            );
        }).on('error', reject);
    });
}

describe('withWebBuild with WEB_BUILD_DIR', () => {
    let buildDir;
    let originalBuildDir;

    beforeEach(() => {
        originalBuildDir = process.env.WEB_BUILD_DIR;
        buildDir = mkdtempSync(path.join(tmpdir(), 'shared-web-build-'));
        mkdirSync(path.join(buildDir, 'assets'), { recursive: true });
        writeFileSync(path.join(buildDir, 'index.html'), '<!doctype html><p>Shared SPA</p>');
        writeFileSync(path.join(buildDir, 'assets/app.js'), 'console.log("ok");');
        process.env.WEB_BUILD_DIR = buildDir;
    });

    afterEach(() => {
        if (originalBuildDir === undefined) delete process.env.WEB_BUILD_DIR;
        else process.env.WEB_BUILD_DIR = originalBuildDir;
        rmSync(buildDir, { recursive: true, force: true });
    });

    it('serves an existing dev build without deleting it and passes DEV_API_ORIGIN', async () => {
        let htmlResponse;
        let jsResponse;
        let receivedApiOrigin;

        await withWebBuild({ dev: true }, async (origin, apiOrigin) => {
            receivedApiOrigin = apiOrigin;
            htmlResponse = await get(`${origin}/characters/brenna`);
            jsResponse = await get(`${origin}/assets/app.js`);
        });

        expect(receivedApiOrigin).toBe(DEV_API_ORIGIN);

        expect(htmlResponse).toEqual({
            status: 200,
            contentType: 'text/html',
            body: '<!doctype html><p>Shared SPA</p>',
        });

        expect(jsResponse).toEqual({
            status: 200,
            contentType: 'text/javascript',
            body: 'console.log("ok");',
        });

        expect(existsSync(buildDir)).toBe(true);
    });

    it('rejects a WEB_BUILD_DIR that does not contain index.html', async () => {
        rmSync(path.join(buildDir, 'index.html'));

        await expect(withWebBuild({ dev: true }, async () => {})).rejects.toThrow(
            `WEB_BUILD_DIR does not contain a web build: ${buildDir}`,
        );
    });
});
