const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { homedir } = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');

/**
 * Runs a callback in a fresh headless Chromium tab and closes the browser afterward.
 *
 * @param run - The callback that uses the tab and returns the result of the run.
 * @param args - Extra Chromium flags for this run.
 */
async function withChromiumTab(run, args = []) {
    // Chromium is a snap, which can't write to a hidden folder and has its own /tmp.
    const profile = mkdtempSync(path.join(homedir(), '5e-chromium-'));
    const chromium = spawn(
        'chromium',
        ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...args],
        // Jest gives each test file its own copy of the environment, which a child process only gets
        // when it's passed on.
        { env: process.env, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    const exited = new Promise((resolve) => chromium.on('close', resolve));
    let browser;

    try {
        browser = await connect(await devToolsAddress(chromium));
        const tab = await openTab(browser);
        return await run(tab);
    } finally {
        // Closing drops the connection, so this command's reply may never come.
        if (browser) browser.send('Browser.close').catch(() => {});
        else chromium.kill();
        await exited;
        rmSync(profile, { recursive: true, force: true });
    }
}

/** Resolves to the WebSocket address Chromium prints to stderr once DevTools is listening. */
function devToolsAddress(chromium) {
    return new Promise((resolve, reject) => {
        let output = '';
        chromium.stderr.on('data', (chunk) => {
            output += chunk;
            const address = output.match(/DevTools listening on (\S+)\n/)?.[1];
            if (address) resolve(address);
        });
        chromium.on('error', reject);
        chromium.on('close', () => reject(new Error(`Chromium didn't start:\n${output}`)));
    });
}

/**
 * Connects to DevTools. `send` resolves to a command's result, and rejects when the command fails
 * or Chromium goes away. `onRequest` is called with each request that `Fetch.enable` pauses.
 */
async function connect(address) {
    const socket = new WebSocket(address);
    const replies = new Map();
    let nextId = 0;
    const browser = { send, onRequest: null };
    const disconnected = new Promise((_, reject) => {
        socket.addEventListener('close', () => reject(new Error('Chromium closed')));
    });
    // Nothing may be waiting on a command when Chromium closes.
    disconnected.catch(() => {});

    socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data);
        if (message.id) replies.get(message.id)?.(message);
        else if (message.method === 'Fetch.requestPaused') browser.onRequest(message.params);
    });

    async function send(method, params, sessionId) {
        const id = ++nextId;
        const reply = new Promise((resolve) => replies.set(id, resolve));
        socket.send(JSON.stringify({ id, method, params, sessionId }));
        try {
            const { result, error } = await Promise.race([reply, disconnected]);
            if (error) throw new Error(`${method}: ${error.message}`);
            return result;
        } finally {
            replies.delete(id);
        }
    }

    await Promise.race([
        new Promise((resolve) => socket.addEventListener('open', resolve)),
        disconnected,
    ]);
    return browser;
}

/** Opens the one tab that every page loads in. */
async function openTab(browser) {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => browser.send(method, params, sessionId);
    // Scripts added for a new document only run once this is on.
    await send('Page.enable');

    return {
        send,
        /** Runs JavaScript in the page and resolves to its value, awaiting a promise. */
        async evaluate(expression) {
            const { result, exceptionDetails } = await send('Runtime.evaluate', {
                expression,
                awaitPromise: true,
                returnByValue: true,
            });
            if (exceptionDetails) {
                throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
            }
            return result.value;
        },
        /** Answers the page's API requests from `reply`, until the next page sets its own. */
        async answerApi(origin, reply) {
            browser.onRequest = ({ requestId, request }) => {
                const answer = reply(new URL(request.url));
                if (!answer) return;

                send('Fetch.fulfillRequest', {
                    requestId,
                    responseCode: answer.status,
                    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
                    body: Buffer.from(JSON.stringify(answer.body)).toString('base64'),
                }).catch(() => {
                    // The page canceled the request, as a new search does to the last one.
                });
            };
            await send('Fetch.enable', { patterns: [{ urlPattern: `${origin}/api/*` }] });
        },
    };
}

function resize(tab, width, height, deviceScaleFactor = 1) {
    return tab.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor,
        mobile: false,
    });
}

/** Polls a page condition through navigation until it succeeds or times out. */
async function waitFor(tab, expression, expected) {
    const deadline = Date.now() + 10000;
    while (Date.now() <= deadline) {
        try {
            if (await tab.evaluate(expression)) return;
        } catch (error) {
            // A navigation can replace the execution context between polls.
            if (
                !/^Runtime.evaluate: (Execution context was destroyed|Cannot find context|Inspected target navigated)/.test(
                    error.message,
                )
            ) {
                throw error;
            }
        }
        await sleep(50);
    }
    throw new Error(`"${expected}" never appeared`);
}

async function waitForSelector(tab, selector) {
    return waitFor(tab, `Boolean(document.querySelector(${JSON.stringify(selector)}))`, selector);
}

async function clickElement(tab, selector) {
    const clicked = await tab.evaluate(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element) return false;
        element.click();
        return true;
    })()`);
    if (!clicked) throw new Error(`${selector} not found`);
}

module.exports = { clickElement, resize, waitFor, waitForSelector, withChromiumTab };
