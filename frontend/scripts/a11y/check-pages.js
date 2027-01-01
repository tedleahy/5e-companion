// cspell:words backgrounding
const { spawn } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { availableParallelism, homedir } = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');

/**
 * What runs inside each page. Read as text, because Jest would rewrite functions defined here. Only read
 * for a check, so screenshots work without axe-core installed.
 */
function pageScript() {
    return [require.resolve('axe-core/axe.min.js'), path.join(__dirname, 'page-checks.js')]
        .map((file) => readFileSync(file, 'utf8'))
        .join('\n');
}

/** How long a page has to show its text, in milliseconds. */
const SHOWS_TIMEOUT = 10000;
/** The window's height before it grows to fit the page, in points. A page can set its own. */
const START_HEIGHT = 900;
/** Upper bound on concurrent headless tabs so memory stays modest alongside parallel runs. */
const MAX_CONCURRENCY = 6;
/** Flags that keep every parallel headless window animating and responsive without throttling. */
const PARALLEL_FLAGS = [
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
];

/**
 * Checks every page at every width in one headless Chromium, distributing pages across isolated
 * worker tabs, with axe-core and a hit-area check. Resolves to the violations in `pages` and
 * `widths` order, each `{ page, width, rule, name, detail }`. Rejects, naming the page and width,
 * when a page can't be checked. `pages.js` describes a page's fields.
 *
 * @param options.origin - The server the pages' routes are on, such as `http://127.0.0.1:8933`.
 * @param options.apiOrigin - The API origin intercepted for `reply`. Defaults to `origin`.
 * @param options.pages - The pages to open, in order.
 * @param options.widths - The window widths to open each page at, in points. A page's own `widths`
 *   replace these.
 * @param options.onPage - Optional progress callback receiving each page name before its first width.
 * @param options.concurrency - Maximum number of pages to check in parallel. Defaults to a bounded
 *   share of CPU threads.
 */
async function checkPages({
    origin,
    apiOrigin = origin,
    pages,
    widths,
    onPage,
    concurrency = defaultConcurrency(),
}) {
    if (pages.length === 0) return [];

    const workerCount = Math.min(pages.length, Math.max(1, concurrency));
    const flags = workerCount > 1 ? PARALLEL_FLAGS : [];

    return withBrowserConnection(async (browser) => {
        const results = new Array(pages.length);
        let nextIndex = 0;
        let firstError = null;

        const runWorker = async () => {
            const tab = await openTab(browser, { isolated: workerCount > 1 });
            while (!firstError) {
                const index = nextIndex;
                nextIndex += 1;
                if (index >= pages.length) return;

                const page = pages[index];
                onPage?.(page.name);
                const pageWidths = page.widths ?? widths;
                results[index] = await checkOnePage(tab, origin, apiOrigin, page, pageWidths);
            }
        };

        const workers = Array.from({ length: workerCount }, () =>
            runWorker().catch((error) => {
                if (!firstError) {
                    firstError = error;
                    // Stop in-flight workers promptly instead of waiting for their timeouts.
                    browser.send('Browser.close').catch(() => {});
                }
            }),
        );
        await Promise.all(workers);
        if (firstError) throw firstError;

        return results.flat();
    }, flags);
}

/** Picks a default worker count that scales with the machine without starving parallel runs. */
function defaultConcurrency() {
    return Math.max(1, Math.min(MAX_CONCURRENCY, Math.floor(availableParallelism() / 2)));
}

/**
 * Runs a browser check in a fresh Chromium profile and cleans it up even on failure.
 *
 * @param check - Given the open tab. Its result is returned.
 * @param flags - Extra Chromium command line flags.
 */
async function withBrowser(check, flags = []) {
    return withBrowserConnection(async (browser) => check(await openTab(browser)), flags);
}

/** Launches one headless Chromium, connects over DevTools, and always tears down the profile. */
async function withBrowserConnection(run, flags = []) {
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
        return await run(browser);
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
 * or Chromium goes away. Request interception callbacks are scoped per `sessionId` so parallel
 * tabs never cross-talk.
 */
async function connect(address) {
    const socket = new WebSocket(address);
    let nextId = 1;
    const replies = new Map();
    const requestHandlers = new Map();
    const browser = {
        send,
        setRequestHandler: (sessionId, handler) => requestHandlers.set(sessionId, handler),
        clearRequestHandler: (sessionId) => requestHandlers.delete(sessionId),
    };
    let failConnection;
    const disconnected = new Promise((_, reject) => {
        failConnection = reject;
        socket.addEventListener('close', () => reject(new Error('Chromium closed')));
    });
    // Nothing may be waiting on a command when Chromium closes.
    disconnected.catch(() => {});

    socket.addEventListener('message', ({ data }) => {
        try {
            const message = JSON.parse(data);
            if (message.id) {
                const resolve = replies.get(message.id);
                replies.delete(message.id);
                resolve?.(message);
            } else if (message.method === 'Fetch.requestPaused') {
                requestHandlers.get(message.sessionId)?.(message.params);
            }
        } catch (error) {
            failConnection(error);
        }
    });

    async function send(method, params, sessionId) {
        const id = nextId;
        nextId += 1;
        const reply = new Promise((resolve) => replies.set(id, resolve));
        try {
            socket.send(JSON.stringify({ id, method, params, sessionId }));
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

/**
 * Opens one tab on `browser`. When `isolated` is true, puts it in its own browser context and
 * window so concurrent tabs never share storage, focus, or background throttling.
 */
async function openTab(browser, { isolated = false } = {}) {
    let browserContextId;
    if (isolated) {
        ({ browserContextId } = await browser.send('Target.createBrowserContext'));
    }
    const { targetId } = await browser.send('Target.createTarget', {
        url: 'about:blank',
        ...(browserContextId ? { browserContextId, newWindow: true } : {}),
    });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    let tabError = null;
    let rejectTab;
    const tabFailed = new Promise((_, reject) => {
        rejectTab = reject;
    });
    tabFailed.catch(() => {});
    /** Requests that never got an answer. They outlive their page. */
    const unanswered = [];
    const failTab = (error) => {
        if (tabError) return;
        tabError = error;
        rejectTab(error);
    };
    const send = (method, params) => {
        if (tabError) return Promise.reject(tabError);
        return Promise.race([browser.send(method, params, sessionId), tabFailed]);
    };
    // Scripts added for a new document only run once this is on.
    await send('Page.enable');

    return {
        send,
        /** Re-throws any asynchronous failure captured from this tab's interception handler. */
        throwIfFailed() {
            if (tabError) throw tabError;
        },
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
         * `disableApi` lets them through.
         *
         * @param origin - The API's origin, which can differ from the page's.
         * @param reply - Given the request's `URL` and method, returns `{ status, body }`, or
         *   `{ networkError }` with a DevTools `Network.ErrorReason`, or null to never answer. It can
         *   also return a promise of one of those, to answer later.
         */
        async answerApi(origin, reply) {
            browser.setRequestHandler(sessionId, async ({ requestId, request }) => {
                try {
                    // A page on another origin asks permission first, and gives up unless that
                    // succeeds, even when the actual reply is an error or pending.
                    if (request.method === 'OPTIONS') {
                        send('Fetch.fulfillRequest', {
                            requestId,
                            responseCode: 200,
                            responseHeaders: [
                                { name: 'Access-Control-Allow-Origin', value: '*' },
                                {
                                    name: 'Access-Control-Allow-Headers',
                                    value: 'Authorization, Content-Type',
                                },
                                {
                                    name: 'Access-Control-Allow-Methods',
                                    value: 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
                                },
                            ],
                            body: '',
                        }).catch(() => {});
                        return;
                    }

                    const answer = await reply(new URL(request.url), request.method);
                    if (!answer) {
                        unanswered.push(requestId);
                        return;
                    }

                    const sent = answer.networkError
                        ? send('Fetch.failRequest', { requestId, errorReason: answer.networkError })
                        : send('Fetch.fulfillRequest', {
                              requestId,
                              responseCode: answer.status,
                              responseHeaders: [
                                  { name: 'Content-Type', value: 'application/json' },
                                  { name: 'Access-Control-Allow-Origin', value: '*' },
                                  {
                                      name: 'Access-Control-Allow-Headers',
                                      value: 'Authorization, Content-Type',
                                  },
                              ],
                              body: Buffer.from(JSON.stringify(answer.body)).toString('base64'),
                          });
                    sent.catch(() => {
                        // The page canceled the request, as a new search does to the last one.
                    });
                } catch (error) {
                    failTab(error);
                }
            });
            await send('Fetch.enable', { patterns: [{ urlPattern: `${origin}/api/*` }] });
        },
        /**
         * Turns off API interception on this tab and drops its handler. Also drops the requests it never
         * answered, which Chromium would otherwise send on to the real API.
         */
        async disableApi() {
            browser.clearRequestHandler(sessionId);
            for (const requestId of unanswered.splice(0)) {
                // The page can have given up on it already.
                await send('Fetch.failRequest', { requestId, errorReason: 'Aborted' }).catch(
                    () => {},
                );
            }
            await send('Fetch.disable');
        },
    };
}

/**
 * Only pages explicitly marked `reuseAcrossWidths` reuse one loaded SPA across widths, and never
 * when they have interactive mutations or environment overrides. Fresh loads stay the safe default
 * so starting-width-dependent state cannot hide bugs on unverified pages.
 */
function canReuseAcrossWidths(page) {
    return (
        Boolean(page.reuseAcrossWidths) && !page.click && !page.type && !page.scroll && !page.unset
    );
}

/** Checks one page across all of its widths, reusing the loaded SPA across widths when safe. */
async function checkOnePage(tab, origin, apiOrigin, page, pageWidths) {
    const violations = [];
    const reuse = canReuseAcrossWidths(page);

    for (let index = 0; index < pageWidths.length; index += 1) {
        const width = pageWidths[index];
        const found = await (
            reuse && index > 0
                ? recheckAtWidth(tab, page, width)
                : checkPage(tab, origin, apiOrigin, page, width)
        ).catch((error) => {
            throw new Error(`${page.name} at ${width}: ${error.message}`, { cause: error });
        });
        violations.push(...found.map((one) => ({ page: page.name, width, ...one })));
    }

    return violations;
}

/** Resizes an already-loaded, already-instrumented page to `width` and re-runs the checks. */
async function recheckAtWidth(tab, page, width) {
    await resize(tab, width, startHeight(page));
    await waitTwoFrames(tab);
    await waitForText(tab, page.shows);
    return runChecks(tab, page, width);
}

function startHeight({ pinned, height }) {
    return pinned?.height ?? height ?? START_HEIGHT;
}

async function checkPage(tab, origin, apiOrigin, page, width) {
    const { route, shows, reply, type, scroll, unset } = page;
    await resize(tab, width, startHeight(page));
    if (reply) await tab.answerApi(apiOrigin, reply);
    else await tab.disableApi();

    // Clear the previous page's DOM so `waitForText` can never match stale text before navigation.
    await tab.evaluate('document.body?.replaceChildren()');

    // A development build defines each setting on process.env as it starts, so this drops one then.
    const script = unset
        ? await tab.send('Page.addScriptToEvaluateOnNewDocument', {
              source: `window.process = { env: new Proxy({}, {
                  defineProperty: (env, name, descriptor) =>
                      name === ${JSON.stringify(unset)} ||
                      Reflect.defineProperty(env, name, descriptor),
              }) };`,
          })
        : null;
    try {
        await tab.send('Page.navigate', { url: origin + route });
        await waitForText(tab, shows);
    } finally {
        if (script) await tab.send('Page.removeScriptToEvaluateOnNewDocument', script);
    }
    if (type) {
        const field = `[aria-label="${type.into}"]`;
        const input = JSON.stringify(`input${field}, textarea${field}`);
        await tab.evaluate(`document.querySelector(${input}).focus()`);
        // React ignores a value assigned from a script, so type it.
        await tab.send('Input.insertText', { text: type.text });
        await waitForText(tab, type.shows);
    }
    for (const click of [page.click ?? []].flat()) {
        const selector = JSON.stringify(click.selector);
        const clicked = await tab.evaluate(`(() => {
            const element = document.querySelector(${selector});
            if (!element) return false;
            if (${Boolean(click.key)}) element.focus();
            else element.click();
            return true;
        })()`);
        if (!clicked) throw new Error(`${click.selector} not found`);
        // For a control that a script's click doesn't change, such as a row of boxes.
        for (const event of click.key ? ['rawKeyDown', 'keyUp'] : []) {
            await tab.send('Input.dispatchKeyEvent', { type: event, key: click.key });
        }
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

    await tab.evaluate(pageScript());
    return runChecks(tab, page, width);
}

/** Runs the checks on an open page that already has `pageScript`. */
async function runChecks(tab, page, width) {
    const { fits, scroll, pinned } = page;
    if (pinned) await waitForPinned(tab, pinned);
    // Whatever is scrolled out of a window that doesn't grow can't answer, so a pinned page only
    // checks the part that's always in view.
    const within = JSON.stringify(pinned?.selector ?? null);
    // Before the window grows, because the scrollbars that make a page narrowest go away then.
    const misfits = fits ? await tab.evaluate(`pageChecks.misfits(${within})`) : [];
    // Growing the window would un-scroll a scrolled state (such as a compact sticky header), and
    // replace a layout that only short windows have.
    if (scroll || pinned) await waitTwoFrames(tab);
    else await growToFit(tab, width, startHeight(page));
    const found = await tab.evaluate(`pageChecks.violations(${within})`);
    tab.throwIfFailed();
    return [...misfits, ...found];
}

/**
 * Waits until a pinned element shows its short layout. Checks skip hidden controls, so without this
 * a page that hid the element, or kept its taller layout, would pass.
 */
async function waitForPinned(tab, { selector, waitFor }) {
    const deadline = Date.now() + SHOWS_TIMEOUT;
    const probe = `pageChecks.isVisible(${JSON.stringify(selector)}, ${JSON.stringify(waitFor)})`;
    while (!(await tab.evaluate(probe))) {
        if (Date.now() > deadline) {
            throw new Error(`"${waitFor}" never appeared in "${selector}"`);
        }
        await sleep(50);
    }
}

function waitTwoFrames(tab) {
    return tab.evaluate(
        'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))',
    );
}

function resize(tab, width, height) {
    return tab.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
    });
}

function waitForText(tab, text) {
    return waitFor(
        tab,
        `document.body?.innerText.includes(${JSON.stringify(text)})`,
        `"${text}" never appeared`,
    );
}

function waitForSelector(tab, selector) {
    return waitFor(
        tab,
        `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
        `"${selector}" never appeared`,
    );
}

/** Polls the page until an expression is true, failing with `message` if it never is. */
async function waitFor(tab, expression, message) {
    const deadline = Date.now() + SHOWS_TIMEOUT;
    for (;;) {
        try {
            if (await tab.evaluate(expression)) return;
        } catch (error) {
            // Page.navigate can acknowledge the request while Chromium is replacing the document.
            if (error.message !== 'Runtime.evaluate: Inspected target navigated or closed')
                throw error;
        }
        if (Date.now() > deadline) throw new Error(message);
        await sleep(50);
    }
}

/**
 * Makes the window taller until nothing scrolls vertically, because axe skips what's scrolled out
 * of view and a point outside the window never answers.
 */
async function growToFit(tab, width, startsAt) {
    let height = startsAt;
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
