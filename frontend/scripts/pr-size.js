const { execFileSync } = require('node:child_process');

const START = '<!-- pr-size:start -->';
const END = '<!-- pr-size:end -->';

const APP = 'App code';
const TESTS = 'Tests';
const TOOLING = 'Tooling and config';
const DATA = 'Generated and data files';
const DOCS = 'Docs and mockups';
const OTHER = 'Other';

/** The table's rows, in order. */
const CATEGORIES = [APP, TESTS, TOOLING, DATA, DOCS, OTHER];

/** Which category a path belongs to. The first match wins, so exceptions come before their folder. */
const RULES = [
    [DATA, /(^|\/)(package-lock\.json|Gemfile\.lock|skills-lock\.json)$/],
    [DATA, /^backend\/db\/(structure\.sql|(\w+_)?schema\.rb)$/],
    [DATA, /^(contracts|srd-json-files)\/.*\.json$/],
    [DOCS, /\.md$/],
    [DOCS, /^(docs|mockups|\.agents|\.claude)\//],
    [TESTS, /\.(test|spec)\.[jt]sx?$/],
    [TESTS, /^(backend\/test|frontend\/src\/test-utils)\//],
    // The accessibility and smoke checks drive the app in a browser, so they're tests in all but name.
    [TESTS, /^frontend\/scripts\/(a11y\/|check-a11y\.js$|[\w-]*(smoke|fixture)\.js$)/],
    // Only developers see the component library. Release builds redirect away from it.
    [TOOLING, /^frontend\/src\/(app|screens)\/component-library[^/]*$/],
    [APP, /^frontend\/(src|assets)\//],
    [APP, /^backend\/(app|lib|db)\//],
    [APP, /^backend\/config\/(routes\.rb$|srd\/)/],
    [TOOLING, /^(backend|frontend|bin|\.github)\//],
    // Files at the root, such as compose.yaml.
    [TOOLING, /^[^/]+$/],
];

/**
 * Puts a table of the lines changed, by kind of file, at the top of a pull request's description.
 * Usage: `node scripts/pr-size.js <number> [--print]`. With `--print` it shows the table and changes
 * nothing. It needs the `gh` command, signed in or with `GH_TOKEN` set.
 */
function main() {
    const [number, option] = process.argv.slice(2);
    if (!/^\d+$/.test(number ?? '') || (option !== undefined && option !== '--print')) {
        process.stderr.write('Usage: pr-size.js <pull request number> [--print]\n');
        process.exitCode = 1;
        return;
    }

    // gh fills in {owner} and {repo} from GH_REPO or the folder's remote.
    const pullRequest = `repos/{owner}/{repo}/pulls/${number}`;
    const pages = JSON.parse(gh(['api', '--paginate', '--slurp', `${pullRequest}/files`]));
    const files = pages.flat();
    // Read the description last, so an edit made while the files were loading isn't overwritten.
    const { body, changed_files: changedFiles } = JSON.parse(gh(['api', pullRequest]));

    // GitHub lists at most 3,000 files. Failing is better than showing a total that's too small.
    if (files.length < changedFiles) {
        throw new Error(`GitHub listed ${files.length} of ${changedFiles} changed files.`);
    }

    const table = sizeTable(files);
    if (option === '--print') {
        process.stdout.write(`${table}\n`);
        return;
    }

    const updated = withSizeTable(body ?? '', table);
    if (updated === body) return;
    gh(
        ['api', '--method', 'PATCH', pullRequest, '--input', '-'],
        JSON.stringify({ body: updated }),
    );
}

/**
 * @param args - The arguments for `gh`.
 * @param input - Text for its standard input.
 */
function gh(args, input) {
    return execFileSync('gh', args, {
        encoding: 'utf8',
        input,
        stdio: ['pipe', 'pipe', 'inherit'],
        // The file list includes every patch, which can pass the default limit of 1 MB.
        maxBuffer: 256 * 1024 * 1024,
    });
}

/** The table's row for a path relative to the repository root. */
function categoryOf(file) {
    return RULES.find(([, pattern]) => pattern.test(file))?.[0] ?? OTHER;
}

/**
 * The Markdown for a pull request's size, without the markers. Categories with no changed lines are left out.
 * @param files - The changed files, as GitHub's API lists them.
 */
function sizeTable(files) {
    const totals = new Map(CATEGORIES.map((name) => [name, { additions: 0, deletions: 0 }]));
    const total = { additions: 0, deletions: 0 };
    for (const { filename, additions, deletions } of files) {
        for (const count of [totals.get(categoryOf(filename)), total]) {
            count.additions += additions;
            count.deletions += deletions;
        }
    }

    const app = totals.get(APP);
    const appSize = hasLines(app) ? `${lineCounts(app)} of app code` : 'no app code';
    const heading = `**Size: ${appSize}** (${lineCounts(total)} in total)`;
    const rows = CATEGORIES.filter((name) => hasLines(totals.get(name))).map((name) => {
        const { additions, deletions } = totals.get(name);
        const cells = [name, `+${additions}`, `−${deletions}`];
        return `| ${cells.map((cell) => (name === APP ? `**${cell}**` : cell)).join(' | ')} |`;
    });
    if (rows.length === 0) return heading;

    return [heading, '', '| | Added | Removed |', '|---|--:|--:|', ...rows].join('\n');
}

function hasLines({ additions, deletions }) {
    return additions + deletions > 0;
}

function lineCounts({ additions, deletions }) {
    return `+${additions} −${deletions}`;
}

/**
 * Puts the table at the top of a description, in place of any table already there.
 * @param body - The current description, which may be empty.
 * @param table - The Markdown from `sizeTable`.
 */
function withSizeTable(body, table) {
    const rest = body.replace(new RegExp(`${START}[^]*?${END}`, 'g'), '').trimStart();
    // The blank line after the start marker lets GitHub read what follows as Markdown.
    const block = `${START}\n\n${table}\n\n${END}`;
    return rest === '' ? block : `${block}\n\n${rest}`;
}

if (require.main === module) main();

module.exports = { categoryOf, sizeTable, withSizeTable };
