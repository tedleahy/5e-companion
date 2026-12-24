// cspell:words uiautomator apos armorring
const USAGE =
    'Usage: bin/android-shot <route> [--font-scale 2]... [--to "Text on screen"]... ' +
    '[--window 720x1100] [--port 8081]';

/**
 * Reads the command line into `{ route, fontScales, targets, port, window }`. Throws the usage
 * message when it doesn't make sense.
 *
 * @param args - The arguments after the script's name.
 */
function parseArgs(args) {
    const options = { route: null, fontScales: [], targets: [], port: null, window: null };
    for (let index = 0; index < args.length; index += 1) {
        const arg = args[index];
        if (!arg.startsWith('--')) {
            if (options.route !== null) throw new Error(USAGE);
            options.route = arg;
            continue;
        }
        index += 1;
        const value = args[index];
        if (value === undefined) throw new Error(USAGE);
        if (arg === '--to') options.targets.push(value);
        else if (arg === '--font-scale') options.fontScales.push(positive(value));
        else if (arg === '--port') options.port = positive(value);
        else if (arg === '--window') options.window = windowSize(value);
        else throw new Error(USAGE);
    }
    // The route goes into a command run on the emulator, so only plain paths and simple query
    // parameters are allowed.
    if (!/^\/[\w./-]*(?:\?[\w.-]+=[\w.-]+(?:&[\w.-]+=[\w.-]+)*)?$/.test(options.route ?? '')) {
        throw new Error(USAGE);
    }
    if (options.fontScales.length === 0) options.fontScales.push(1);
    return options;
}

function positive(value) {
    const number = Number(value);
    if (!(number > 0)) throw new Error(USAGE);
    return number;
}

/** Reads `720x1100` into a width and height in points. */
function windowSize(value) {
    const [, width, height] = /^(\d+)x(\d+)$/.exec(value) ?? [];
    return { width: positive(width), height: positive(height) };
}

/**
 * Reads Android's screen dump into the nodes that have text or a label, in screen order.
 *
 * @param xml - What `uiautomator dump` wrote.
 */
function parseNodes(xml) {
    return [...xml.matchAll(/<node [^>]*>/g)]
        .map(([tag]) => ({
            text: attribute(tag, 'text'),
            label: attribute(tag, 'content-desc'),
            top: Number(/ bounds="\[-?\d+,(-?\d+)\]/.exec(tag)?.[1]),
            app: attribute(tag, 'package'),
        }))
        .filter((node) => node.text || node.label);
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };

function attribute(tag, name) {
    const value = new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] ?? '';
    return value.replace(/&(amp|lt|gt|quot|apos);/g, (entity) => ENTITIES[entity]);
}

/** Whether a node's text or label is exactly `target`. */
function hasText(node, target) {
    return node.text === target || node.label === target;
}

/**
 * The screenshot's file name, such as `component-library-armorring-2x.png`.
 *
 * @param route - The app route, starting with a slash.
 * @param target - The text scrolled to, or null for the top of the page.
 * @param fontScale - The text size, where 1 is the default.
 * @param window - The `--window` size, or null for the phone's own screen.
 */
function shotName(route, target, fontScale, window) {
    const slug = `${route} ${target ?? ''}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    const size = window ? `-${window.width}x${window.height}` : '';
    return `${slug || 'characters'}${size}-${fontScale}x.png`;
}

/** The SDK a version of the expo package belongs to: `58.1.4` is SDK `58`. */
function sdkMajor(version) {
    return version.split('.')[0];
}

module.exports = { hasText, parseArgs, parseNodes, sdkMajor, shotName };
