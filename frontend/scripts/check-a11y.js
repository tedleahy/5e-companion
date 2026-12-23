const { withWebBuild } = require('./web-build');
const { checkPages } = require('./a11y/check-pages');
const { PAGES, WIDTHS } = require('./a11y/pages');

/**
 * Builds the app for the web and checks every page in `a11y/pages.js` at every width. Prints each
 * violation, and exits non-zero when there are any.
 */
async function main() {
    await withWebBuild({ dev: true }, async (origin) => {
        const violations = await checkPages({
            origin,
            pages: PAGES,
            widths: WIDTHS,
            onPage: (name) => console.log(`Checking accessibility for ${name}`),
        });
        for (const { page, width, rule, name, detail } of violations) {
            console.log(`${page} at ${width}: ${rule}: "${name}" ${detail}`);
        }
        console.log(
            `${violations.length} violations on ${PAGES.length} pages at ${WIDTHS.length} widths`,
        );
        if (violations.length > 0) process.exitCode = 1;
    });
}

main();
