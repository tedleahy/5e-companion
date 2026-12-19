const { readFileSync } = require('node:fs');
const path = require('node:path');

const { clickElement, resize, waitFor, waitForSelector, withChromiumTab } = require('../chromium');

/** Runs inside each page. Read as text, because Jest would rewrite functions defined here. */
const PAGE_SCRIPT = [require.resolve('axe-core/axe.min.js'), path.join(__dirname, 'page-checks.js')]
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');

/** The window's height before it grows to fit the page, in points. */
const START_HEIGHT = 900;

/**
 * Checks every page at every width in one headless Chromium, with axe-core and a hit-area check.
 * Resolves to the violations, each `{ page, width, rule, name, detail }`. Rejects, naming the page
 * and width, when a page can't be checked. `pages.js` describes a page's fields.
 *
 * @param options.origin - The server the pages' routes are on, such as `http://127.0.0.1:8933`.
 * @param options.pages - The pages to open, in order.
 * @param options.widths - The window widths to open each page at, in points.
 */
async function checkPages({ origin, pages, widths }) {
    return withChromiumTab(async (tab) => {
        const violations = [];
        for (const page of pages) {
            for (const width of widths) {
                const found = await checkPage(tab, origin, page, width).catch((error) => {
                    throw new Error(`${page.name} at ${width}: ${error.message}`, { cause: error });
                });
                violations.push(...found.map((one) => ({ page: page.name, width, ...one })));
            }
        }
        return violations;
    });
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
        await clickElement(tab, click.selector);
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

function waitForText(tab, text) {
    return waitFor(tab, `document.body?.innerText.includes(${JSON.stringify(text)})`, text);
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

module.exports = { checkPages };
