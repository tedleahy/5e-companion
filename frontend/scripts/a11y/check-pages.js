const { spawn } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { homedir } = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');

/** Runs inside each page. Read as text, because Jest would rewrite functions defined here. */
const PAGE_SCRIPT = [require.resolve('axe-core/axe.min.js'), path.join(__dirname, 'page-checks.js')]
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');

/** How long a page has to show its text, in milliseconds. */
const SHOWS_TIMEOUT = 10000;
/** The window's height before it grows to fit the page, in points. */
const START_HEIGHT = 900;

/**
 * Checks every page at every width in one headless Chromium, with axe-core and a hit-area check.
 * Resolves to the violations, each `{ page, width, rule, name, detail }`. Rejects, naming the page
 * and width, when a page can't be checked. `pages.js` describes a page's fields.
 *
 * @param options.origin - The server the pages' routes are on, such as `http://127.0.0.1:8933`.
 * @param options.pages - The pages to open, in order.
 * @param options.widths - The window widths to open each page at, in points. A page's own `widths`
 *   replace these.
 * @param options.onPage - Optional progress callback receiving each page name before its first width.
 */
async function checkPages({ origin, pages, widths, onPage }) {
    return withBrowser(async (tab) => {
        const violations = [];
        for (const page of pages) {
            onPage?.(page.name);
            for (const width of page.widths ?? widths) {
                const found = await checkPage(tab, origin, page, width).catch((error) => {
                    throw new Error(`${page.name} at ${width}: ${error.message}`, { cause: error });
                });
                violations.push(...found.map((one) => ({ page: page.name, width, ...one })));
            }
        }
        return violations;
    });
}

/**
 * Runs a browser check in a fresh Chromium profile and cleans it up even on failure.
 *
 * @param check - Given the open tab. Its result is returned.
 * @param flags - Extra Chromium command line flags.
 */
async function withBrowser(check, flags = []) {
    // Chromium is a snap, which can't write to a hidden folder and has its own /tmp.
    const profile = mkdtempSync(path.join(homedir(), 'a11y-chromium-'));
    const chromium = spawn(
        'chromium',
        ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...flags],
        // Jest gives each test file its own copy of the environment, which a child process only gets
        // when it's passed on.
        { env: process.env, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    const exited = new Promise((resolve) => chromium.on('close', resolve));
    let browser;

    try {
        browser = await connect(await devToolsAddress(chromium));
        const tab = await openTab(browser);
        return await check(tab);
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
    const browser = { send, onRequest: null };
    const disconnected = new Promise((_, reject) => {
        socket.addEventListener('close', () => reject(new Error('Chromium closed')));
    });
    // Nothing may be waiting on a command when Chromium closes.
    disconnected.catch(() => {});

    socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data);
        if (message.id) replies.get(message.id)(message);
        else if (message.method === 'Fetch.requestPaused') browser.onRequest(message.params);
    });

    async function send(method, params, sessionId) {
        const id = replies.size + 1;
        const reply = new Promise((resolve) => replies.set(id, resolve));
        socket.send(JSON.stringify({ id, method, params, sessionId }));
        const { result, error } = await Promise.race([reply, disconnected]);
        if (error) throw new Error(`${method}: ${error.message}`);

        return result;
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
        /**
         * Answers the page's API requests from `reply`, until the next page sets its own or
         * `Fetch.disable` lets them through.
         *
         * @param origin - The API's origin, which can differ from the page's.
         * @param reply - Given the request's `URL`, returns `{ status, body }`, or
         *   `{ networkError }` with a DevTools `Network.ErrorReason`, or null to never answer.
         */
        async answerApi(origin, reply) {
            browser.onRequest = ({ requestId, request }) => {
                const answer = reply(new URL(request.url));
                if (!answer) return;

                const sent = answer.networkError
                    ? send('Fetch.failRequest', { requestId, errorReason: answer.networkError })
                    : send('Fetch.fulfillRequest', {
                          requestId,
                          // A page on another origin asks permission first, and gives up unless
                          // that succeeds, even when the reply is an error.
                          responseCode: request.method === 'OPTIONS' ? 200 : answer.status,
                          responseHeaders: [
                              { name: 'Content-Type', value: 'application/json' },
                              { name: 'Access-Control-Allow-Origin', value: '*' },
                              { name: 'Access-Control-Allow-Headers', value: 'Authorization' },
                          ],
                          body: Buffer.from(JSON.stringify(answer.body)).toString('base64'),
                      });
                sent.catch(() => {
                    // The page canceled the request, as a new search does to the last one.
                });
            };
            await send('Fetch.enable', { patterns: [{ urlPattern: `${origin}/api/*` }] });
        },
    };
}

async function checkPage(tab, origin, { route, shows, reply, type, click, scroll, unset }, width) {
    await resize(tab, width, START_HEIGHT);
    if (reply) await tab.answerApi(origin, reply);
    // A development build defines each setting on process.env as it starts, so this drops one then.
    const script = await tab.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `window.process = { env: new Proxy({}, {
            defineProperty: (env, name, descriptor) =>
                name === ${JSON.stringify(unset ?? null)} ||
                Reflect.defineProperty(env, name, descriptor),
        }) };`,
    });
    await tab.send('Page.navigate', { url: origin + route });
    await waitForText(tab, shows);
    await tab.send('Page.removeScriptToEvaluateOnNewDocument', script);
    if (type) {
        const input = JSON.stringify(`input[aria-label="${type.into}"]`);
        await tab.evaluate(`document.querySelector(${input}).focus()`);
        // React ignores a value assigned from a script, so type it.
        await tab.send('Input.insertText', { text: type.text });
        await waitForText(tab, type.shows);
    }
    if (click) {
        const selector = JSON.stringify(click.selector);
        const clicked = await tab.evaluate(`(() => {
            const element = document.querySelector(${selector});
            if (!element) return false;
            element.click();
            return true;
        })()`);
        if (!clicked) throw new Error(`${click.selector} not found`);
        if (click.waitFor) await waitForSelector(tab, click.waitFor);
        if (click.shows) await waitForText(tab, click.shows);
    }
    if (scroll) {
        const scrollerSelector = JSON.stringify(scroll.selector);
        const fillSelector = JSON.stringify(scroll.fillSelector ?? null);
        const fillHeight = Number(scroll.fillHeight ?? 0);
        const y = Number(scroll.y);
        const scrolled = await tab.evaluate(`(() => {
            if (${fillSelector} && ${fillHeight} > 0) {
                const container = document.querySelector(${fillSelector});
                if (!container) return false;
                const filler = document.createElement('div');
                filler.setAttribute('aria-hidden', 'true');
                filler.style.height = '${fillHeight}px';
                container.appendChild(filler);
            }
            const scroller = document.querySelector(${scrollerSelector});
            if (!scroller) return false;
            scroller.scrollTop = ${y};
            scroller.dispatchEvent(new Event('scroll'));
            return true;
        })()`);
        if (!scrolled) throw new Error(`could not scroll ${scroll.selector}`);
        if (scroll.waitFor) await waitForSelector(tab, scroll.waitFor);
    }

    await tab.evaluate(PAGE_SCRIPT);
    // A scrolled state (such as a compact sticky header) would un-scroll if the window grew to fit.
    if (!scroll) await growToFit(tab, width);
    else
        await tab.evaluate(
            'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))',
        );
    return tab.evaluate('pageChecks.violations()');
}

function resize(tab, width, height) {
    return tab.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
    });
}

async function waitForText(tab, text) {
    const deadline = Date.now() + SHOWS_TIMEOUT;
    const probe = `document.body?.innerText.includes(${JSON.stringify(text)})`;
    for (;;) {
        try {
            if (await tab.evaluate(probe)) return;
        } catch (error) {
            // Page.navigate can acknowledge the request while Chromium is replacing the document.
            if (error.message !== 'Runtime.evaluate: Inspected target navigated or closed')
                throw error;
        }
        if (Date.now() > deadline) throw new Error(`"${text}" never appeared`);
        await sleep(50);
    }
}

async function waitForSelector(tab, selector) {
    const deadline = Date.now() + SHOWS_TIMEOUT;
    while (!(await tab.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`))) {
        if (Date.now() > deadline) throw new Error(`"${selector}" never appeared`);
        await sleep(50);
    }
}

/**
 * Makes the window taller until nothing scrolls vertically, because axe skips what's scrolled out
 * of view and a point outside the window never answers.
 */
async function growToFit(tab, width) {
    let height = START_HEIGHT;
    // A scroller that's a share of the window's height takes a few rounds. One with a fixed height
    // never fits.
    for (let round = 0; round < 20; round += 1) {
        const overflow = await tab.evaluate('pageChecks.verticalOverflow()');
        if (overflow <= 0) return;

        height += overflow;
        await resize(tab, width, height);
    }
    throw new Error('something still scrolls however tall the window is');
}

module.exports = { checkPages, withBrowser, waitForSelector, waitForText };
